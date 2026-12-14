using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

internal sealed class PortalClient : IDisposable
{
    private readonly HttpClient http;
    private readonly JavaScriptSerializer json = new JavaScriptSerializer();
    private string token;
    public Uri Address { get; private set; }
    public string UserId { get; private set; }

    public PortalClient(Uri address, HttpMessageHandler handler = null)
    {
        Address = address;
        http = new HttpClient(handler ?? new HttpClientHandler { AllowAutoRedirect = false, UseProxy = !address.IsLoopback });
        http.Timeout = TimeSpan.FromSeconds(6);
    }

    public static Uri ParseAddress(string value)
    {
        Uri address;
        if (!Uri.TryCreate(value.Trim(), UriKind.Absolute, out address) ||
            (address.Scheme != Uri.UriSchemeHttps && !(address.Scheme == Uri.UriSchemeHttp && address.IsLoopback)) ||
            address.UserInfo.Length != 0 || address.Query.Length != 0 || address.Fragment.Length != 0)
            throw new ArgumentException("Укажите адрес портала HTTPS. HTTP разрешён только на этом компьютере.");
        return new Uri(address.AbsoluteUri.TrimEnd('/') + "/");
    }

    public async Task SignIn(string login, string password)
    {
        using (var request = new HttpRequestMessage(HttpMethod.Post, new Uri(Address, "api/auth/login")))
        {
            request.Content = new StringContent(json.Serialize(new { email = login, password = password }), Encoding.UTF8, "application/json");
            var session = await Read<Session>(request).ConfigureAwait(false);
            if (session == null || session.user == null || String.IsNullOrEmpty(session.access_token) || String.IsNullOrEmpty(session.user.id))
                throw new InvalidOperationException("Сервер не вернул данные входа.");
            if (session.user.mustChangePassword)
                throw new InvalidOperationException("Сначала смените временный пароль в портале.");
            UserId = session.user.id;
            token = session.access_token;
        }
    }

    private async Task<T> Read<T>(HttpRequestMessage request) where T : class
    {
        using (var response = await http.SendAsync(request).ConfigureAwait(false))
        {
            if (response.StatusCode == HttpStatusCode.Unauthorized || response.StatusCode == HttpStatusCode.Forbidden)
                throw new UnauthorizedAccessException("Требуется вход в портал.");
            response.EnsureSuccessStatusCode();
            var text = await response.Content.ReadAsStringAsync().ConfigureAwait(false);
            return String.IsNullOrWhiteSpace(text) ? null : json.Deserialize<T>(text);
        }
    }

    private async Task<T> Get<T>(string path) where T : class
    {
        using (var request = new HttpRequestMessage(HttpMethod.Get, new Uri(Address, path)))
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            request.Headers.CacheControl = new CacheControlHeaderValue { NoCache = true };
            return await Read<T>(request).ConfigureAwait(false);
        }
    }

    public Task<IncomingCall> CurrentCall() { return Get<IncomingCall>("api/community/calls/current"); }
    public Task<Chat[]> Chats() { return Get<Chat[]>("api/community/channels"); }
    public Uri ChatLink(string chatId) { return new Uri(Address, "community?chat=" + Uri.EscapeDataString(chatId)); }

    public void Dispose() { token = null; http.Dispose(); }

    private sealed class Session
    {
        public string access_token { get; set; }
        public SessionUser user { get; set; }
    }

    private sealed class SessionUser
    {
        public string id { get; set; }
        public bool mustChangePassword { get; set; }
    }
}

internal sealed class IncomingCall
{
    public string id { get; set; }
    public string channelId { get; set; }
    public string recipientId { get; set; }
    public string mode { get; set; }
    public string status { get; set; }

    public bool IsRingingFor(string userId)
    {
        return status == "ringing" && recipientId == userId &&
            !String.IsNullOrEmpty(id) && !String.IsNullOrEmpty(channelId);
    }
}

internal sealed class Chat
{
    public string id { get; set; }
    public string type { get; set; }
    public ChatMessage[] messages { get; set; }
}

internal sealed class ChatMessage
{
    public string id { get; set; }
    public string authorId { get; set; }
    public string createdAt { get; set; }
}

internal sealed class MessageCursor
{
    private readonly Dictionary<string, ChatMessage> latest = new Dictionary<string, ChatMessage>();
    private string baseline;

    public string Observe(Chat[] chats, string userId, DateTime now)
    {
        string newestChat = null;
        string newestAt = null;
        foreach (var chat in chats.Where(chat => chat.type == "CHAT" && !String.IsNullOrEmpty(chat.id)))
        {
            var message = chat.messages == null ? null : chat.messages.FirstOrDefault();
            if (message == null || String.IsNullOrEmpty(message.id) || String.IsNullOrEmpty(message.authorId) || String.IsNullOrEmpty(message.createdAt))
                continue;
            ChatMessage previous;
            latest.TryGetValue(chat.id, out previous);
            if (previous != null && (String.CompareOrdinal(message.createdAt, previous.createdAt) < 0 ||
                (message.createdAt == previous.createdAt && String.CompareOrdinal(message.id, previous.id) <= 0)))
                continue;
            latest[chat.id] = message;
            if (baseline == null || message.authorId == userId || (previous == null && String.CompareOrdinal(message.createdAt, baseline) <= 0))
                continue;
            if (newestAt == null || String.CompareOrdinal(message.createdAt, newestAt) > 0)
            {
                newestAt = message.createdAt;
                newestChat = chat.id;
            }
        }
        if (baseline == null) baseline = now.ToUniversalTime().ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
        return newestChat;
    }
}
