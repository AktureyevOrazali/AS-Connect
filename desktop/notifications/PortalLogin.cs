using System;
using System.Drawing;
using System.Net.Http;
using System.Threading.Tasks;
using System.Windows.Forms;

internal sealed class PortalLogin : Form
{
    private readonly TextBox address = new TextBox();
    private readonly TextBox login = new TextBox();
    private readonly TextBox password = new TextBox { UseSystemPasswordChar = true };
    private readonly Label status = new Label { AutoSize = true, ForeColor = Color.Firebrick, MaximumSize = new Size(415, 0) };
    private readonly Button submit = new Button { Text = "Войти", AutoSize = true };
    private readonly Button cancel = new Button { Text = "Отмена", AutoSize = true, DialogResult = DialogResult.Cancel };
    private bool pending;
    public PortalClient Client { get; private set; }

    public PortalLogin(Uri initialAddress)
    {
        Text = "AS-Connect · Уведомления Windows";
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        ClientSize = new Size(455, 330);
        MaximizeBox = false;
        MinimizeBox = false;
        Font = SystemFonts.MessageBoxFont;
        address.Text = initialAddress.AbsoluteUri;
        var fields = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, Padding = new Padding(16) };
        fields.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        fields.Controls.Add(new Label
        {
            Text = "Войдите в свою учётную запись портала. После входа приложение останется в области уведомлений Windows.",
            AutoSize = true,
            MaximumSize = new Size(420, 0),
            Margin = new Padding(0, 0, 0, 12)
        });
        AddField(fields, "Адрес портала", address);
        AddField(fields, "Логин или email", login);
        AddField(fields, "Пароль", password);
        fields.Controls.Add(status);
        var buttons = new FlowLayoutPanel { Dock = DockStyle.Fill, AutoSize = true, FlowDirection = FlowDirection.RightToLeft };
        buttons.Controls.Add(submit);
        buttons.Controls.Add(cancel);
        fields.Controls.Add(buttons);
        Controls.Add(fields);
        AcceptButton = submit;
        CancelButton = cancel;
        submit.Click += async (s, e) => await Authorize();
        FormClosing += (s, e) => { if (pending) e.Cancel = true; };
        Shown += (s, e) => login.Focus();
    }

    private static void AddField(TableLayoutPanel fields, string caption, TextBox input)
    {
        fields.Controls.Add(new Label { Text = caption, AutoSize = true });
        input.Dock = DockStyle.Fill;
        input.AccessibleName = caption;
        input.Margin = new Padding(0, 3, 0, 8);
        fields.Controls.Add(input);
    }

    private async Task Authorize()
    {
        if (pending) return;
        var identifier = login.Text.Trim();
        if (identifier.Length == 0 || password.Text.Length == 0)
        {
            status.Text = "Укажите логин и пароль.";
            return;
        }
        Uri uri;
        try { uri = PortalClient.ParseAddress(address.Text); }
        catch (ArgumentException error) { status.Text = error.Message; return; }
        pending = true;
        submit.Enabled = cancel.Enabled = false;
        status.Text = "Входим в портал…";
        var connection = new PortalClient(uri);
        var secret = password.Text;
        password.Clear();
        try
        {
            await connection.SignIn(identifier, secret);
            Client = connection;
        }
        catch (UnauthorizedAccessException) { status.Text = "Не удалось войти. Проверьте логин и пароль."; }
        catch (HttpRequestException) { status.Text = "Портал недоступен. Проверьте адрес, сеть и сертификат HTTPS."; }
        catch (TaskCanceledException) { status.Text = "Портал долго не отвечает. Попробуйте ещё раз."; }
        catch (InvalidOperationException error) { status.Text = error.Message; }
        catch (ArgumentException) { status.Text = "Адрес не вернул корректный ответ портала."; }
        finally
        {
            secret = null;
            pending = false;
            submit.Enabled = cancel.Enabled = true;
            if (Client == null) connection.Dispose();
        }
        if (Client != null) DialogResult = DialogResult.OK;
    }
}
