using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Media;
using System.Net;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        using (var singleInstance = new Mutex(false, @"Local\ASConnectNotifications"))
        {
            try
            {
                if (!singleInstance.WaitOne(0)) return;
            }
            catch (AbandonedMutexException) { }
            try
            {
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                using (var tray = new PortalTray()) Application.Run(tray);
            }
            finally { singleInstance.ReleaseMutex(); }
        }
    }
}

internal sealed class PortalTray : ApplicationContext
{
    private readonly NotifyIcon icon;
    private readonly ContextMenuStrip menu = new ContextMenuStrip();
    private readonly ToolStripMenuItem login = new ToolStripMenuItem("Войти в портал");
    private readonly ToolStripMenuItem open = new ToolStripMenuItem("Открыть портал");
    private readonly ToolStripMenuItem signOut = new ToolStripMenuItem("Выйти из учётной записи");
    private readonly ToolStripMenuItem sound = new ToolStripMenuItem("Звук уведомлений") { Checked = true, CheckOnClick = true };
    private readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer { Interval = 2500 };
    private readonly SoundPlayer chime = MakeSound(false);
    private readonly SoundPlayer ringtone = MakeSound(true);
    private PortalClient client;
    private MessageCursor messages;
    private Uri address = new Uri("http://localhost:5174/");
    private Uri notificationLink;
    private string ringingId;
    private string dismissedCall;
    private int pollNumber;
    private bool polling;
    private bool signingIn;

    public PortalTray()
    {
        icon = new NotifyIcon { Icon = SystemIcons.Information, Text = "AS-Connect — требуется вход", ContextMenuStrip = menu, Visible = true };
        menu.Items.AddRange(new ToolStripItem[] { login, open, sound, signOut, new ToolStripSeparator(), new ToolStripMenuItem("Закрыть приложение", null, (s, e) => ExitThread()) });
        login.Click += (s, e) => SignIn();
        open.Click += (s, e) => Open(address);
        signOut.Click += (s, e) => Disconnect(false);
        sound.CheckedChanged += (s, e) => { if (!sound.Checked) { chime.Stop(); ringtone.Stop(); } };
        icon.DoubleClick += (s, e) => { if (client == null) SignIn(); else Open(notificationLink ?? address); };
        icon.BalloonTipClicked += (s, e) => Open(notificationLink ?? address);
        timer.Tick += async (s, e) => await Poll();
        signOut.Enabled = false;
        // Start after the Windows message loop is running so the sign-in form stays responsive.
        EventHandler showLogin = null;
        showLogin = (s, e) => { Application.Idle -= showLogin; SignIn(); };
        Application.Idle += showLogin;
    }

    private void SignIn()
    {
        if (signingIn || client != null) return;
        signingIn = true;
        try
        {
            using (var form = new PortalLogin(address))
            {
                if (form.ShowDialog() != DialogResult.OK) return;
                client = form.Client;
                address = client.Address;
                messages = new MessageCursor();
                pollNumber = 0;
                icon.Text = "AS-Connect — уведомления включены";
                login.Enabled = false;
                signOut.Enabled = true;
                timer.Start();
            }
        }
        finally { signingIn = false; }
    }

    private async Task Poll()
    {
        if (polling || client == null) return;
        polling = true;
        var session = client;
        try
        {
            var call = await session.CurrentCall();
            if (session != client) return;
            icon.Text = "AS-Connect — уведомления включены";
            HandleCall(session, call);
            if (pollNumber++ % 3 != 0) return;
            var chats = await session.Chats();
            if (session != client || chats == null) return;
            var chatId = messages.Observe(chats, session.UserId, DateTime.UtcNow);
            if (chatId != null && ringingId == null)
                Show("Новое сообщение", session.ChatLink(chatId), chime);
        }
        catch (UnauthorizedAccessException)
        {
            if (session == client) Disconnect(true);
        }
        catch (Exception error)
        {
            if (!(error is System.Net.Http.HttpRequestException || error is TaskCanceledException ||
                error is ArgumentException || error is InvalidOperationException)) throw;
            if (session == client)
            {
                icon.Text = "AS-Connect — связь с порталом прервана";
                ringtone.Stop();
            }
        }
        finally { polling = false; }
    }

    private void HandleCall(PortalClient session, IncomingCall call)
    {
        if (call == null || !call.IsRingingFor(session.UserId))
        {
            if (ringingId != null) ringtone.Stop();
            ringingId = null;
            return;
        }
        if (call.id == dismissedCall) return;
        if (call.id == ringingId)
        {
            Play(ringtone);
            return;
        }
        ringingId = call.id;
        Show(call.mode == "video" ? "Входящий видеозвонок" : "Входящий аудиозвонок", session.ChatLink(call.channelId), ringtone);
    }

    private void Show(string title, Uri link, SoundPlayer player)
    {
        notificationLink = link;
        icon.ShowBalloonTip(10000, title, "AS-Connect · Нажмите, чтобы открыть портал", ToolTipIcon.Info);
        Play(player);
    }

    private void Play(SoundPlayer player)
    {
        if (!sound.Checked) return;
        try { player.Play(); }
        catch (InvalidOperationException) { }
    }

    private void Open(Uri link)
    {
        try
        {
            Process.Start(new ProcessStartInfo(link.AbsoluteUri) { UseShellExecute = true });
            if (ringingId != null && link == notificationLink)
            {
                dismissedCall = ringingId;
                ringtone.Stop();
            }
        }
        catch (System.ComponentModel.Win32Exception)
        {
            icon.ShowBalloonTip(5000, "AS-Connect", "Не удалось открыть браузер.", ToolTipIcon.Warning);
        }
    }

    private void Disconnect(bool expired)
    {
        timer.Stop();
        ringtone.Stop();
        chime.Stop();
        if (client != null) client.Dispose();
        client = null;
        login.Enabled = true;
        signOut.Enabled = false;
        ringingId = dismissedCall = null;
        notificationLink = null;
        icon.Text = "AS-Connect — требуется вход";
        if (expired) icon.ShowBalloonTip(10000, "AS-Connect", "Срок входа истёк. Войдите через значок приложения.", ToolTipIcon.Info);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            Disconnect(false);
            timer.Dispose();
            icon.Visible = false;
            icon.Dispose();
            menu.Dispose();
            chime.Dispose();
            ringtone.Dispose();
        }
        base.Dispose(disposing);
    }

    internal static SoundPlayer MakeSound(bool call)
    {
        const int rate = 22050;
        int spacing = call ? 4200 : 2500;
        int durationSamples = call ? 3500 : 2200;
        int[] notes = call ? new[] { 523, 659, 523 } : new[] { 659, 880 };
        int samples = spacing * (notes.Length - 1) + durationSamples;
        var stream = new MemoryStream();
        var writer = new BinaryWriter(stream);
        writer.Write(0x46464952); writer.Write(36 + 2 * samples); writer.Write(0x45564157);
        writer.Write(0x20746d66); writer.Write(16); writer.Write((short)1); writer.Write((short)1);
        writer.Write(rate); writer.Write(rate * 2); writer.Write((short)2); writer.Write((short)16);
        writer.Write(0x61746164); writer.Write(samples * 2);
        for (int i = 0; i < samples; i++)
        {
            var note = i / spacing;
            var offset = i % spacing;
            var level = Math.Max(0, Math.Min(1, Math.Min(offset, durationSamples - offset) / 300.0));
            writer.Write((short)(7500 * level * Math.Sin(2 * Math.PI * notes[note] * offset / rate)));
        }
        writer.Flush();
        stream.Position = 0;
        return new SoundPlayer(stream);
    }
}
