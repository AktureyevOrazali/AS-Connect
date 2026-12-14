using System;
using System.Net;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;

internal static class NotificationTests
{
    private static int Main()
    {
        try
        {
            Run().GetAwaiter().GetResult();
            using (var chime = PortalTray.MakeSound(false)) { chime.Load(); Require(chime.IsLoadCompleted, "Chime did not load"); }
            using (var ringtone = PortalTray.MakeSound(true)) { ringtone.Load(); Require(ringtone.IsLoadCompleted, "Ringtone did not load"); }
            Console.WriteLine("PASS: Windows client authentication and polling, new incoming messages, ringing calls and safe chat links");
            return 0;
        }
        catch (Exception e)
        {
            Console.Error.WriteLine(e);
            return 1;
        }
    }

    private static async Task Run()
    {
        try
        {
            PortalClient.ParseAddress("http://192.0.2.10/");
            throw new Exception("Insecure network endpoint accepted");
        }
        catch (ArgumentException) { }
        var handler = new FixtureHandler();
        var now = new DateTime(2026, 12, 3, 10, 0, 0, DateTimeKind.Utc);
        using (var client = new PortalClient(PortalClient.ParseAddress("https://portal.example/"), handler))
        {
            await client.SignIn("fixture", "synthetic");
            Require(client.UserId == "employee", "Account identity not retained");
            Require((await client.CurrentCall()).IsRingingFor(client.UserId), "Incoming call was not identified");
            Require(!(await client.CurrentCall()).IsRingingFor("other"), "Call surfaced for another user");
            var cursor = new MessageCursor();
            Require(cursor.Observe(await client.Chats(), client.UserId, now) == null, "Initial history triggered a notification");
            handler.MessageId = "002";
            handler.Author = "employee";
            Require(cursor.Observe(await client.Chats(), client.UserId, now) == null, "Own message triggered a notification");
            handler.MessageId = "003";
            handler.Author = "other";
            Require(cursor.Observe(await client.Chats(), client.UserId, now) == "dm-team", "An incoming message was missed");
            Require(cursor.Observe(await client.Chats(), client.UserId, now) == null, "Duplicate notification");
            Require(client.ChatLink("a/b#c").AbsoluteUri == "https://portal.example/community?chat=a%2Fb%23c", "Unsafe chat link");
            handler.Expired = true;
            try { await client.CurrentCall(); }
            catch (UnauthorizedAccessException) { return; }
            throw new Exception("Expired token was not detected");
        }
    }

    private static void Require(bool value, string description)
    {
        if (!value) throw new Exception(description);
    }

    private sealed class FixtureHandler : HttpMessageHandler
    {
        public bool Expired;
        public string MessageId = "001";
        public string Author = "other";

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            if (request.RequestUri.AbsolutePath == "/api/auth/login")
            {
                var body = await request.Content.ReadAsStringAsync();
                Require(body.Contains("fixture") && body.Contains("synthetic"), "Login was not posted as JSON");
                return Response("{\"access_token\":\"test-token\",\"user\":{\"id\":\"employee\"}}");
            }
            Require(request.Headers.Authorization.ToString() == "Bearer test-token", "The device did not authenticate the poll");
            if (Expired) return new HttpResponseMessage(HttpStatusCode.Unauthorized);
            if (request.RequestUri.AbsolutePath == "/api/community/calls/current")
                return Response("{\"id\":\"call\",\"status\":\"ringing\",\"channelId\":\"dm-team\",\"recipientId\":\"employee\",\"mode\":\"video\"}");
            Require(request.RequestUri.AbsolutePath == "/api/community/channels", "Unexpected request path");
            return Response("[{\"id\":\"dm-team\",\"type\":\"CHAT\",\"messages\":[{\"id\":\"" + MessageId + "\",\"authorId\":\"" + Author + "\",\"createdAt\":\"2026-12-03T10:01:00.000Z\"}]}]");
        }

        private static HttpResponseMessage Response(string json)
        {
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(json) };
        }
    }
}
