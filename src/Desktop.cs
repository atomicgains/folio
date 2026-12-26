using System;
using System.IO;
using System.Text;
using System.Linq;
using System.Drawing;
using System.Reflection;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Collections.Generic;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.IO.Compression;
using System.Web.Script.Serialization;
using System.Threading;
using System.Threading.Tasks;
using System.Text.RegularExpressions;
using Microsoft.Win32;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly:AssemblyTitle("Folio")]
[assembly:AssemblyProduct("Folio")]
[assembly:AssemblyDescription("Folio • Offline DOCX, PPTX and PDF editor")]
[assembly:AssemblyCompany("Folio Desktop")]
[assembly:AssemblyVersion("3.5.0.0")]
[assembly:AssemblyFileVersion("3.5.0.0")]

namespace Folio
{
// Windows process bootstrap. Load only the SDK pinned and embedded by the build.
static class Boot
{
    public static readonly string Exe = Assembly.GetExecutingAssembly().Location;
#if QA
    public static readonly string Root = Path.Combine(Path.GetDirectoryName(Exe), "QA");
#else
    public static readonly string Root =
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FolioWriter");
#endif
    public static string Loader;
    public static byte[] Data(string name)
    {
        using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        {
            if (s == null)
                return null;
            using (var ms = new MemoryStream())
            {
                s.CopyTo(ms);
                return ms.ToArray();
            }
        }
    }
    public static string Hash(byte[] bytes)
    {
        using (var alg = SHA256.Create()) return BitConverter.ToString(alg.ComputeHash(bytes)).Replace("-", "");
    }
    public static void ShowError(Exception e)
    {
        MessageBox.Show(e.GetBaseException().Message, "Folio", MessageBoxButtons.OK, MessageBoxIcon.Warning);
    }
    [STAThread]
    static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
            if (args.Length == 1 && args[0] == "--register")
            {
                Association.Add();
                return;
            }
            if (args.Length == 1 && args[0] == "--unregister")
            {
                Association.Remove();
                return;
            }
            AppDomain.CurrentDomain.AssemblyResolve += (s, e) =>
            {
                string n = new AssemblyName(e.Name).Name;
                if (n == "Microsoft.Web.WebView2.Core" || n == "Microsoft.Web.WebView2.WinForms")
                    return Assembly.Load(Data(n + ".dll"));
                return null;
            };
            byte[] dll = Data("WebView2Loader.dll");
            Loader = Path.Combine(Root, "Runtime", Hash(dll).Substring(0, 16));
            Directory.CreateDirectory(Loader);
            string path = Path.Combine(Loader, "WebView2Loader.dll");
            if (!File.Exists(path))
            {
                string temp = path + "." + Guid.NewGuid().ToString("N");
                File.WriteAllBytes(temp, dll);
                try
                {
                    File.Move(temp, path);
                }
                catch (IOException)
                {
                    File.Delete(temp);
                    if (!File.Exists(path))
                        throw;
                }
            }
            if (!Hash(dll).Equals(Hash(File.ReadAllBytes(path))))
                throw new InvalidDataException("The local WebView2 loader could not be verified.");
            Start(args);
        }
        catch (Exception e)
        {
#if QA
            File.WriteAllText(Path.Combine(Root, "fatal.txt"), e.ToString());
#else
            ShowError(e);
#endif
            Environment.ExitCode = 1;
        }
    }
    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    static void Start(string[] args)
    {
        CoreWebView2Environment.SetLoaderDllFolderPath(Loader);
        Application.Run(new Desktop(args));
    }
}
// Per-user Open With choices. Windows owns the user’s actual default selection.
static class Association
{
    const string Id = "FolioWriter.Document.1", PdfId = "FolioWriter.PDF.1", DeckId = "FolioWriter.Presentation.1",
                 App = "Folio", Key = @"Software\FolioWriter\Capabilities";
    static readonly string Installed =
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs",
                     "FolioWriter", "Folio.exe");
    static readonly string AppPath = ResolveApp();
    static string ResolveApp()
    {
        try
        {
            if (String.Equals(Boot.Exe, Installed, StringComparison.OrdinalIgnoreCase))
                return Installed;
            // Portable copies can exceed 90 MB. Avoid allocating two complete
            // executables on the UI thread just to identify an installed copy.
            if (File.Exists(Installed) && new FileInfo(Installed).Length == new FileInfo(Boot.Exe).Length)
                using (var a = File.OpenRead(Installed))
                using (var b = File.OpenRead(Boot.Exe))
                using (var sha = SHA256.Create())
                    if (sha.ComputeHash(a).SequenceEqual(sha.ComputeHash(b)))
                        return Installed;
        }
        catch
        {
        }
        return Boot.Exe;
    }
    static readonly string Shortcut =
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Folio.lnk");
    [DllImport("shell32.dll")]
    static extern void SHChangeNotify(uint id, uint flags, IntPtr a, IntPtr b);
    [DllImport("shlwapi.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    static extern int AssocQueryStringW(uint flags, uint kind, string association, string verb,
                                        StringBuilder result, ref uint length);
    // Ask Windows for the effective handler. Registration alone doesn't make
    // this particular copy of Folio the default. Never change UserChoice.
    static object Handler(string type)
    {
        string label = "Check Windows Settings";
        bool active = false;
        try
        {
            var executable = new StringBuilder(32768);
            uint length = (uint)executable.Capacity;
            if (AssocQueryStringW(0, 2, "." + type, "open", executable, ref length) == 0)
            {
                string path = executable.ToString();
                active = String.Equals(path, AppPath, StringComparison.OrdinalIgnoreCase);
                string name = Path.GetFileNameWithoutExtension(path);
                if (active)
                    label = "Folio · this version";
                else if (name.Equals("OpenWith", StringComparison.OrdinalIgnoreCase))
                    label = "Choose an app";
                else if (name.StartsWith("Folio", StringComparison.OrdinalIgnoreCase))
                    label = name + " · another copy";
                else if (name.Length > 0)
                    label = name.Equals("POWERPNT", StringComparison.OrdinalIgnoreCase) ? "PowerPoint" :
                            name.Equals("WINWORD", StringComparison.OrdinalIgnoreCase) ? "Word" :
                            name.Equals("msedge", StringComparison.OrdinalIgnoreCase) ? "Microsoft Edge" : name;
            }
        }
        catch (Exception) { /* A shell lookup must never prevent opening Settings. */ }
        return new { type, label, active };
    }
    public static object[] Handlers()
    {
        return new[] { Handler("docx"), Handler("pdf"), Handler("pptx") };
    }
    static void Set(string path, string name, object value)
    {
        using (var k = Registry.CurrentUser.CreateSubKey(path)) k.SetValue(name, value);
    }
    public static bool Registered()
    {
        return String.Equals(Convert.ToString(Registry.GetValue(
                                 @"HKEY_CURRENT_USER\Software\Classes\" + Id + @"\shell\open\command", "", "")),
                             Command, StringComparison.OrdinalIgnoreCase);
    }
    static string Command
    {
        get {
            return "\"" + AppPath + "\" \"%1\"";
        }
    }
    public static void Add()
    {
        if (!Registered() &&
            (File.Exists(Shortcut) ||
             Registry.GetValue(@"HKEY_CURRENT_USER\Software\RegisteredApplications", App, null) != null ||
             Registry.GetValue(@"HKEY_CURRENT_USER\Software\Classes\Applications\Folio.exe\shell\open\command", "",
                               null) != null))
            throw new IOException("Another app named Folio is already registered. Use Open with in Explorer and " +
                                  "browse to this executable.");
        string id = @"Software\Classes\" + Id, app = @"Software\Classes\Applications\Folio.exe";
        Set(id, "", "Folio Word document");
        Set(id + @"\DefaultIcon", "", "\"" + AppPath + "\",0");
        Set(id + @"\shell\open\command", "", Command);
        Set(id + @"\Application", "ApplicationName", App);
        Set(app, "FriendlyAppName", App);
        Set(app + @"\SupportedTypes", ".docx", "");
        Set(app + @"\shell\open\command", "", Command);
        using (var k = Registry.CurrentUser.CreateSubKey(@"Software\Classes\.docx\OpenWithProgids"))
            k.SetValue(Id, new byte[0], RegistryValueKind.None);
        string pdf = @"Software\Classes\" + PdfId;
        Set(pdf, "", "Folio PDF document");
        Set(pdf + @"\DefaultIcon", "", "\"" + AppPath + "\",0");
        Set(pdf + @"\shell\open\command", "", Command);
        Set(pdf + @"\Application", "ApplicationName", App);
        Set(app + @"\SupportedTypes", ".pdf", "");
        Set(Key + @"\FileAssociations", ".pdf", PdfId);
        using (var k = Registry.CurrentUser.CreateSubKey(@"Software\Classes\.pdf\OpenWithProgids"))
            k.SetValue(PdfId, new byte[0], RegistryValueKind.None);
        string deck = @"Software\Classes\" + DeckId;
        Set(deck, "", "Folio PowerPoint presentation");
        Set(deck + @"\DefaultIcon", "", "\"" + AppPath + "\",0");
        Set(deck + @"\shell\open\command", "", Command);
        Set(deck + @"\Application", "ApplicationName", App);
        Set(app + @"\SupportedTypes", ".pptx", "");
        Set(Key + @"\FileAssociations", ".pptx", DeckId);
        using (var k = Registry.CurrentUser.CreateSubKey(@"Software\Classes\.pptx\OpenWithProgids"))
            k.SetValue(DeckId, new byte[0], RegistryValueKind.None);
        Set(Key, "ApplicationName", App);
        Set(Key, "ApplicationDescription", "Open, edit and sign PDF files and edit Word and PowerPoint files offline.");
        Set(Key, "ApplicationIcon", "\"" + AppPath + "\",0");
        Set(Key + @"\FileAssociations", ".docx", Id);
        Set(@"Software\RegisteredApplications", App, Key);
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic link = shell.CreateShortcut(Shortcut);
        link.TargetPath = AppPath;
        link.WorkingDirectory = Path.GetDirectoryName(AppPath);
        link.Description = "Folio, offline document, presentation and PDF editor";
        link.IconLocation = AppPath + ",0";
        link.Save();
        SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero);
    }
    public static void Remove()
    {
        if (!Registered())
            return;
        using (var k = Registry.CurrentUser.OpenSubKey(@"Software\Classes\.pdf\OpenWithProgids", true)) if (k != null)
            k.DeleteValue(PdfId, false);
        using (var k = Registry.CurrentUser.OpenSubKey(@"Software\Classes\.pptx\OpenWithProgids", true)) if (k != null)
            k.DeleteValue(DeckId, false);
        foreach (string path in new[] { @"Software\Classes\" + DeckId, @"Software\Classes\" + Id,
                                        @"Software\Classes\" + PdfId, @"Software\Classes\Applications\Folio.exe", Key })
            Registry.CurrentUser.DeleteSubKeyTree(path, false);
        using (var k = Registry.CurrentUser.OpenSubKey(@"Software\Classes\.docx\OpenWithProgids", true)) if (k != null)
            k.DeleteValue(Id, false);
        using (var k = Registry.CurrentUser.OpenSubKey(@"Software\RegisteredApplications",
                                                       true)) if (k != null && (string)k.GetValue(App) == Key)
            k.DeleteValue(App, false);
        if (File.Exists(Shortcut))
        {
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            dynamic link = shell.CreateShortcut(Shortcut);
            if (String.Equals((string)link.TargetPath, AppPath, StringComparison.OrdinalIgnoreCase))
                File.Delete(Shortcut);
        }
        SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero);
    }
}
class Desktop : Form
{
    const string Origin = "https://folio.invalid/";
    const int MaxBytes = 64 * 1024 * 1024;
    readonly WebView2 view = new WebView2();
    CoreWebView2 web;
    readonly string[] args;
    readonly string recents = Path.Combine(Boot.Root, "Recent.txt"), versions = Path.Combine(Boot.Root, "Versions"),
                    drafts = Path.Combine(Boot.Root, "Recovery");
    string current, baseline, draftFile, template = "Untitled", saveToken = "";
    bool dirty, busy, exitAfterSave, allowClose, started, isPdf, isPptx, advanced;
    string Ext
    {
        get {
            return isPdf ? "pdf" : isPptx ? "pptx" : "docx";
        }
    }
    string Label
    {
        get {
            return isPdf ? "PDF document" : isPptx ? "PowerPoint presentation" : "Word document";
        }
    }
    static bool Supported(string f)
    {
        var ext = Path.GetExtension(f);
        return String.Equals(ext, ".pptx", StringComparison.OrdinalIgnoreCase) ||
               String.Equals(ext, ".docx", StringComparison.OrdinalIgnoreCase) ||
               String.Equals(ext, ".pdf", StringComparison.OrdinalIgnoreCase);
    }
    int revision;
    readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 135000000, RecursionLimit = 18 };
    readonly HashSet<string> offered = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    public Desktop(string[] args)
    {
        this.args = args;
        Icon = Icon.ExtractAssociatedIcon(Boot.Exe);
        Text = "Folio";
        BackColor = Color.FromArgb(248, 249, 247);
        MinimumSize = new Size(750, 530);
        StartPosition = FormStartPosition.CenterScreen;
        var area = Screen.FromPoint(Cursor.Position).WorkingArea;
        Size = new Size(Math.Min(1370, (int)(area.Width * .91)), Math.Min(950, (int)(area.Height * .92)));
        if (area.Width < 1380 || area.Height < 850)
            WindowState = FormWindowState.Maximized;
        Directory.CreateDirectory(versions);
        Directory.CreateDirectory(drafts);
        view.Dock = DockStyle.Fill;
        view.DefaultBackgroundColor = BackColor;
        Controls.Add(view);
        Shown += Init;
        FormClosing += ClosingEditor;
#if QA
        Size = new Size(1280, 870);
        WindowState = FormWindowState.Normal;
        ShowInTaskbar = false;
        Opacity = 0;
        var timeout = new System.Windows.Forms.Timer { Interval = 75000 };
        timeout.Tick += (s, e) =>
        {
            Log("TIMEOUT");
            allowClose = true;
            Close();
        };
        timeout.Start();
#endif
    }
    async void Init(object sender, EventArgs e)
    {
        try
        {
            var env = await CoreWebView2Environment.CreateAsync(
                null, Path.Combine(Boot.Root, "WebView"),
                new CoreWebView2EnvironmentOptions(
                    "--disable-background-networking --disable-features=msEdgeSidebarV2"));
            await view.EnsureCoreWebView2Async(env);
            web = view.CoreWebView2;
            var cfg = web.Settings;
            cfg.AreDevToolsEnabled = false;
            cfg.AreDefaultContextMenusEnabled = false;
            cfg.AreBrowserAcceleratorKeysEnabled = false;
            cfg.IsZoomControlEnabled = false;
            cfg.IsStatusBarEnabled = false;
            cfg.IsPinchZoomEnabled = false;
            cfg.AreHostObjectsAllowed = false;
            cfg.IsPasswordAutosaveEnabled = false;
            cfg.IsGeneralAutofillEnabled = false;
            web.Profile.IsPasswordAutosaveEnabled = false;
            web.Profile.IsGeneralAutofillEnabled = false;
            web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All,
                                              CoreWebView2WebResourceRequestSourceKinds.All);
            web.WebResourceRequested += Resource;
            web.FrameNavigationStarting += (s, a) =>
            {
                if (a.Uri != "about:blank" && a.Uri != Origin+"advanced.html" && a.Uri != Origin+"advanced.html?cpu" && !a.Uri.StartsWith("blob:" + Origin))
                    a.Cancel = true;
            };
            web.NavigationStarting += (s, a) =>
            {
                if (a.Uri != Origin + "index.html" || started)
                    a.Cancel = true;
            };
            web.NewWindowRequested += (s, a) =>
            {
                a.Handled = true;
                if (a.IsUserInitiated)
                    AskLink(a.Uri);
            };
            web.PermissionRequested += (s, a) =>
            {
                a.State = a.PermissionKind == CoreWebView2PermissionKind.ClipboardRead && a.IsUserInitiated &&
                                  a.Uri.StartsWith(Origin)
                              ? CoreWebView2PermissionState.Allow
                              : CoreWebView2PermissionState.Deny;
            };
            web.DownloadStarting += (s, a) =>
            {
                // In-memory PDF exports need a native save prompt, including split archives and OCR.
                var ext = Path.GetExtension(a.ResultFilePath).ToLowerInvariant();
                if (!isPdf || !a.DownloadOperation.Uri.StartsWith("blob:" + Origin) ||
                    !new[] { ".pdf", ".png", ".jpg", ".jpeg", ".zip", ".txt" }.Contains(ext))
                {
                    a.Cancel = true;
                    return;
                }
                var defer = a.GetDeferral();
                a.Handled = true;
                BeginInvoke(
                    (Action)(() =>
                             {
                                 try
                                 {
                                     using (var d =
                                                new SaveFileDialog { FileName = Path.GetFileName(a.ResultFilePath),
                                                                     Filter = "Export (*" + ext + ")|*" + ext,
                                                                     DefaultExt = ext.Substring(1), AddExtension = true,
                                                                     OverwritePrompt = true, RestoreDirectory = true })
                                     {
                                         if (d.ShowDialog(this) == DialogResult.OK &&
                                             String.Equals(Path.GetExtension(d.FileName), ext,
                                                           StringComparison.OrdinalIgnoreCase) &&
                                             !String.Equals(d.FileName, current, StringComparison.OrdinalIgnoreCase))
                                             a.ResultFilePath = d.FileName;
                                         else
                                             a.Cancel = true;
                                     }
                                 }
                                 finally
                                 {
                                     defer.Complete();
                                 }
                             }));
            };
            web.ProcessFailed += (s, a) =>
            {
                if (a.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited ||
                    a.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited)
                    BeginInvoke((Action)(() =>
                                         {
                                             Error("The editor stopped responding. Reopen Folio and check Saved " +
                                                   "copies for your latest recovery file.");
                                             allowClose = true;
                                             Close();
                                         }));
            };
            web.WebMessageReceived += (s, a) =>
            {
                if (a.Source == Origin + "index.html")
                {
                    var msg = a.WebMessageAsJson;
                    BeginInvoke((Action)(() => Receive(msg)));
                }
            };
            web.Navigate(Origin + "index.html");
        }
        catch (Exception ex)
        {
            Error("Folio could not start the Microsoft Edge WebView2 Runtime.\n\n" + ex.GetBaseException().Message);
            allowClose = true;
            Close();
        }
    }
    void Resource(object sender, CoreWebView2WebResourceRequestedEventArgs e)
    {
        try
        {
            var request = new Uri(e.Request.Uri);
            var key = request.AbsolutePath.TrimStart('/');
              if (key == "snippets/eframe-d31a8450ea12dfc1/inline0.js") key = "craft-inline.js";
              if (key == "models/text-detection.onnx" || key == "models/text-recognition.onnx") key = key.Substring(7);
            byte[] data = null;
            string mime = "application/octet-stream";
            if (request.GetLeftPart(UriPartial.Authority) + "/" == Origin && e.Request.Method == "GET")
            {
                if (Regex.IsMatch(key, @"^fonts/[a-zA-Z0-9_-]+\.(ttf|ttc)$"))
                {
                    var f = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Fonts), key.Substring(6));
                    if (File.Exists(f))
                        data = File.ReadAllBytes(f);
                    mime = "font/ttf";
                }
                else if (Regex.IsMatch(key, @"^[a-zA-Z0-9_.-]+$"))
                {
                    data = Boot.Data("app." + key);
                    switch (Path.GetExtension(key))
                    {
                    case ".js":
                        mime = "application/javascript";
                        break;
                    case ".css":
                        mime = "text/css";
                        break;
                    case ".html":
                        mime = "text/html; charset=utf-8";
                        break;
                    case ".wasm":
                        mime = "application/wasm";
                        break;
                    case ".png":
                        mime = "image/png";
                        break;
                    case ".txt":
                        mime = "text/plain; charset=utf-8";
                        break;
                    }
                }
            }
            e.Response = web.Environment.CreateWebResourceResponse(
                new MemoryStream(data ?? new byte[0]), data == null ? 404 : 200, data == null ? "Not found" : "OK",
                "Content-Type: " + mime + "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
        }
        catch
        {
            e.Response = web.Environment.CreateWebResourceResponse(null, 403, "Blocked", "");
        }
    }
    void AskLink(string link)
    {
        Uri u;
        if (!Uri.TryCreate(link, UriKind.Absolute, out u) || (u.Scheme != "https" && u.Scheme != "http") ||
            u.Host == "folio.invalid")
            return;
        BeginInvoke((Action)(() =>
                             {
                                 if (MessageBox.Show(this, "Open this link in your web browser?\n\n" + u.AbsoluteUri,
                                                     "Folio", MessageBoxButtons.YesNo, MessageBoxIcon.Question,
                                                     MessageBoxDefaultButton.Button2) == DialogResult.Yes)
                                     try
                                     {
                                         Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true });
                                     }
                                     catch (Exception ex)
                                     {
                                         Error(ex.Message);
                                     }
                             }));
    }
    void Post(object obj)
    {
        if (web != null && !IsDisposed)
            web.PostWebMessageAsJson(json.Serialize(obj));
    }
    void Error(string message)
    {
#if QA
        Log("ERROR " + message);
#else
        MessageBox.Show(this, message, "Folio", MessageBoxButtons.OK, MessageBoxIcon.Warning);
#endif
    }
    // The recovery title is deliberately separate from the original path.
    new string Name
    {
        get { return current == null ? template : Path.GetFileName(current); }
    }

    void UpdateTitle()
    {
        Text = (dirty ? "* " : "") + Name + "  –  Folio";
    }
    static string Str(Dictionary<string, object> m, string k)
    {
        return m.ContainsKey(k) ? Convert.ToString(m[k]) : "";
    }
    void NewWindow(string arg)
    {
        Process.Start(new ProcessStartInfo(Boot.Exe, "\"" + arg.Replace("\"", "") + "\"") { UseShellExecute = false });
    }
    static string SafeName(string name)
    {
        string s = Regex.Replace(name, @"[^\p{L}\p{N} ()._-]", "_").Trim();
        return s.Substring(0, Math.Min(64, s.Length));
    }
    // Stage beside the original. File.Replace retains the Windows destination ACL.
    static void Atomic(string dest, byte[] data, bool exists)
    {
        string temp = Path.Combine(Path.GetDirectoryName(dest), ".folio-" + Guid.NewGuid().ToString("N") + ".tmp");
        try
        {
            using (var s = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                s.Write(data, 0, data.Length);
                s.Flush(true);
            }
            if (exists)
                File.Replace(temp, dest, null);
            else
                File.Move(temp, dest);
        }
        finally
        {
            if (File.Exists(temp))
                File.Delete(temp);
        }
    }
    void Check(byte[] b)
    {
        if (b.Length > MaxBytes)
            throw new InvalidDataException(
                "This file exceeds Folio’s 64 MB document limit. Try reducing large pictures in a copy.");
        if (isPdf)
        {
            if (b.Length < 8 || !Encoding.ASCII.GetString(b, 0, Math.Min(b.Length, 1024)).Contains("%PDF-"))
                throw new InvalidDataException("This file does not appear to be a PDF.");
            return;
        }
        if (b.Length < 4 || b[0] != 80 || b[1] != 75)
            throw new InvalidDataException(
                "This is not an ordinary Office file. Unlock password-protected files in the original application first.");
        using (var z = new ZipArchive(new MemoryStream(b), ZipArchiveMode.Read))
        {
            if (z.Entries.Count > 12000 || z.Entries.Sum(x => x.Length) > 384L * 1024 * 1024)
                throw new InvalidDataException("This document is too large when unpacked.");
            if (z.GetEntry("[Content_Types].xml") == null ||
                z.GetEntry(isPptx ? "ppt/presentation.xml" : "word/document.xml") == null)
                throw new InvalidDataException("The document is missing required Office data.");
            // No extraction to disk. Apply limits and refuse active content before calling the renderer.
            var names = new HashSet<string>(StringComparer.Ordinal);
            foreach (var part in z.Entries)
            {
                if (!names.Add(part.FullName) || part.Length > 128L * 1024 * 1024 ||
                    Regex.IsMatch(
                        part.FullName,
                        @"^/|[\x00\\:]|(?:^|/)\.\.(?:/|$)|vbaProject\.bin$|(?:^|/)activeX/|(?:^|/)_xmlsignatures/",
                        RegexOptions.IgnoreCase))
                    throw new InvalidDataException(
                        "Unsafe Office part, embedded macros, signed document or unsupported file size.");
            }
        }
    }
    string[] Recent()
    {
        try
        {
            return File.Exists(recents) ? File.ReadAllLines(recents).Where(Supported).Take(24).ToArray() : new string[0];
        }
        catch
        {
            return new string[0];
        }
    }
    void Remember(string path)
    {
        if (path == null)
            return;
        try
        {
            using (var m = new Mutex(false, @"Local\Folio2026RecentList"))
            {
                if (!m.WaitOne(1000))
                    return;
                try
                {
                    var files = new[] { path }.Concat(Recent()).Distinct(StringComparer.OrdinalIgnoreCase).Take(24);
                    Atomic(recents, Encoding.UTF8.GetBytes(String.Join("\r\n", files)), File.Exists(recents));
                }
                finally
                {
                    m.ReleaseMutex();
                }
            }
        }
        catch
        {
        }
    }
    void Home()
    {
        offered.Clear();
        Func<string, bool, object> info = (f, copy) =>
        {
            offered.Add(f);
            string title = Path.GetFileName(f);
            if (copy)
                title = Regex.Replace(title, @"^.+?__[\da-fA-F]{8}__", "");
            return new { path = f, name = title, folder = Path.GetDirectoryName(f),
                         date = File.Exists(f) ? File.GetLastWriteTime(f).ToString("d MMM yyyy, h:mm tt") : "Unavailable",
                         recovery = Path.GetDirectoryName(f) == drafts };
        };
        var files = Recent().Select(f => info(f, false)).ToArray();
        var copies = Directory.GetFiles(drafts)
                         .Concat(Directory.GetFiles(versions))
                         .Where(Supported)
                         .OrderByDescending(x => File.GetLastWriteTimeUtc(x))
                         .Take(200)
                         .Select(f => info(f, true))
                         .ToArray();
        Post(new { type = "home", files, copies, registered = Association.Registered() });
        Text = "Folio";
    }
    void LoadDocument(string f, bool copy)
    {
#if QA
        var allowed = Path.GetDirectoryName(Boot.Exe) + Path.DirectorySeparatorChar;
        if (!Path.GetFullPath(f).StartsWith(allowed, StringComparison.OrdinalIgnoreCase))
            throw new IOException("QA accepts only generated files in the build folder.");
#endif
        if (!Supported(f))
            throw new InvalidDataException("Choose a PDF, DOCX or PPTX file.");
        isPptx = String.Equals(Path.GetExtension(f), ".pptx", StringComparison.OrdinalIgnoreCase);
        isPdf = String.Equals(Path.GetExtension(f), ".pdf", StringComparison.OrdinalIgnoreCase);
        f = Path.GetFullPath(f);
        var file = new FileInfo(f);
        if (!file.Exists)
            throw new FileNotFoundException(
                "Folio couldn’t find this file. It may have moved or may need to be made available offline.\n\n" + f);
        if (file.Length > MaxBytes)
            throw new InvalidDataException("This file exceeds the 64 MB document limit.");
        var b = File.ReadAllBytes(f);
        Check(b);
        current = copy ? null : f;
        baseline = Boot.Hash(b);
        template = copy ? "Recovered copy" : "Untitled";
        if (!copy)
            Remember(f);
        ShowDoc(b, copy, !copy && file.IsReadOnly);
    }
    void ShowDoc(byte[] b, bool changed, bool readOnly)
    {
        dirty = changed;
        revision = 0;
        UpdateTitle();
        draftFile = Path.Combine(drafts, DateTime.Now.ToString("yyyyMMdd-HHmmss") + "__" +
                                             Guid.NewGuid().ToString("N").Substring(0, 8) + "__" +
                                             SafeName(Path.GetFileNameWithoutExtension(Name)) + "." + Ext);
        Post(new { type = "doc", isPdf, isPptx, name = Name, path = current, bytes = Convert.ToBase64String(b), dirty,
                   readOnly });
    }
    void StartTemplate(string k)
    {
        var names = new Dictionary<string, string> { { "slides", "New presentation" },
                                                     { "pitch", "Project update" },
                                                     { "blank", "Untitled" },
                                                     { "meeting", "Meeting notes" },
                                                     { "letter", "Letter" },
                                                     { "brief", "Project brief" },
                                                     { "resume", "Résumé" } };
        if (!names.ContainsKey(k))
            return;
        isPdf = false;
        isPptx = k == "slides" || k == "pitch";
        current = null;
        template = names[k];
        ShowDoc(Boot.Data("app." + k + "." + Ext), false, false);
    }
    void Open(bool extra, bool onlyPdf = false)
    {
        using (var dialog = new OpenFileDialog {
            Filter = onlyPdf ? "PDF documents (*.pdf)|*.pdf"
                             : "All Folio files|*.docx;*.pptx;*.pdf|PowerPoint presentations (*.pptx)|*.pptx|PDF " +
                               "documents (*.pdf)|*.pdf|Word documents (*.docx)|*.docx",
            Multiselect = true, Title = "Open in Folio", RestoreDirectory = true
        })
        {
            if (dialog.ShowDialog(this) != DialogResult.OK)
                return;
            foreach (var f in dialog.FileNames)
            {
                if (extra)
                    NewWindow(f);
                else
                    LoadDocument(f, false);
                extra = true;
            }
        }
    }
    void StartFile()
    {
        if (args.Length == 0 || String.IsNullOrEmpty(args[0]))
        {
            Home();
            return;
        }
        if (args[0].StartsWith("--new=") &&
            new[] { "blank", "letter", "meeting", "resume", "brief", "slides", "pitch" }.Contains(args[0].Substring(6)))
        {
            StartTemplate(args[0].Substring(6));
            return;
        }
        string p = Path.GetFullPath(args[0]);
        LoadDocument(p, Path.GetDirectoryName(p) == versions || Path.GetDirectoryName(p) == drafts);
        foreach (var f in args.Skip(1).Where(Supported))
            NewWindow(Path.GetFullPath(f));
    }
    void DeleteDraft()
    {
        try
        {
            if (draftFile != null && File.Exists(draftFile))
                File.Delete(draftFile);
        }
        catch
        {
        }
    }
    void Backup(string dest, byte[] old)
    {
        string tag = Boot.Hash(Encoding.UTF8.GetBytes(dest.ToUpperInvariant())).Substring(0, 8);
        string f = Path.Combine(versions, DateTime.UtcNow.ToString("yyyyMMdd-HHmmss-fffffff") + "__" + tag + "__" +
                                              SafeName(Path.GetFileNameWithoutExtension(dest)) + "." + Ext);
        Atomic(f, old, false);
        try
        {
            foreach (var file in Directory.GetFiles(versions, "*__" + tag + "__*." + Ext).OrderByDescending(x => x).Skip(5))
                File.Delete(file);
            foreach (var file in Directory.GetFiles(versions).Where(Supported).OrderByDescending(x => x).Skip(100))
                File.Delete(file);
        }
        catch
        {
        }
    }
    string PickSave(string ext, string label)
    {
#if QA
        if (ext == "pptx")
            return Path.Combine(Boot.Root, Name == "New presentation" ? "Chart.pptx" : "Edited slides.pptx");
        if (ext == "png")
            return Path.Combine(Boot.Root, "Slide.png");
        if (ext == "docx")
            return Path.Combine(Boot.Root, "New sample.docx");
        if (ext == "pdf")
            return Path.Combine(Boot.Root, "Edited sample.pdf");
#endif
        using (var dialog =
                   new SaveFileDialog { Filter = label + " (*." + ext + ")|*." + ext, Title = "Save " + label,
                                        FileName = Path.GetFileNameWithoutExtension(Name) + "." + ext, DefaultExt = ext,
                                        AddExtension = true, OverwritePrompt = true, RestoreDirectory = true })
        {
            if (current != null)
                dialog.InitialDirectory = Path.GetDirectoryName(current);
            if (dialog.ShowDialog(this) != DialogResult.OK)
                return null;
            if (!String.Equals(Path.GetExtension(dialog.FileName), "." + ext, StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("Choose a filename ending in ." + ext + ".");
            return dialog.FileName;
        }
    }
    // Acknowledge the exact revision written. An edit during the picker stays dirty.
    void Save(byte[] bytes, bool saveAs, int rev)
    {
        Check(bytes);
        if (isPdf && !Encoding.ASCII.GetString(bytes, Math.Max(0, bytes.Length - 1024), Math.Min(1024, bytes.Length))
                          .Contains("%%EOF"))
            throw new InvalidDataException("The exported PDF is incomplete.");
        string dest = saveAs || current == null ? PickSave(Ext, Label) : current;
        if (dest == null)
        {
            CancelSave();
            return;
        }
        bool exists = File.Exists(dest);
        bool same = String.Equals(dest, current, StringComparison.OrdinalIgnoreCase);
        if (exists && new FileInfo(dest).Length > MaxBytes)
            throw new IOException("This destination is too large to back up. Please choose a different filename.");
        byte[] old = exists ? File.ReadAllBytes(dest) : null;
        if (same && (!exists || Boot.Hash(old) != baseline || new FileInfo(dest).IsReadOnly))
        {
            if (MessageBox.Show(
                    this,
                    "The original file has changed, moved or become read-only. Save your work under a different name?",
                    "Protect your changes", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes)
            {
                var alt = PickSave(Ext, Label);
                if (alt == null || String.Equals(alt, current, StringComparison.OrdinalIgnoreCase))
                {
                    CancelSave();
                    return;
                }
                dest = alt;
                exists = File.Exists(dest);
                if (exists && new FileInfo(dest).Length > MaxBytes)
                    throw new IOException("Choose a different filename.");
                old = exists ? File.ReadAllBytes(dest) : null;
            }
            else
            {
                CancelSave();
                return;
            }
        }
        var oldHash = exists ? Boot.Hash(old) : null;
        var nextHash = Boot.Hash(bytes);
        if (exists && oldHash != nextHash)
            Backup(dest, old);
        if (exists && Boot.Hash(File.ReadAllBytes(dest)) != oldHash)
            throw new IOException("The file changed during save. Use Save As to keep both versions.");
        if (nextHash != oldHash)
            Atomic(dest, bytes, exists);
        current = dest;
        baseline = nextHash;
        Remember(dest);
        dirty = rev < revision;
        if (!dirty)
            DeleteDraft();
        UpdateTitle();
        Post(new { type = "saved", name = Name, path = current, rev });
        saveToken = "";
        if (exitAfterSave && !dirty)
        {
            allowClose = true;
            BeginInvoke((Action)Close);
        }
        exitAfterSave = false;
    }
    void CancelSave()
    {
        exitAfterSave = false;
        saveToken = "";
        Post(new { type = "cancel" });
    }
    void ClosingEditor(object sender, FormClosingEventArgs e)
    {
        if (allowClose)
            return;
        if (advanced)
        {
            e.Cancel = true;
            Post(new { type = "leaveAdvanced" });
            return;
        }
        if (busy || saveToken != "")
        {
            e.Cancel = true;
            return;
        }
        if (!dirty)
        {
            DeleteDraft();
            return;
        }
        var choice = MessageBox.Show(this, "Save changes to " + Name + " before closing?", "Folio",
                                     MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question);
        if (choice == DialogResult.No)
        {
            DeleteDraft();
            allowClose = true;
            return;
        }
        e.Cancel = true;
        if (choice == DialogResult.Yes)
        {
            exitAfterSave = true;
            saveToken = "closing";
            Post(new { type = "saveNow" });
        }
    }
    async Task Pdf(Dictionary<string, object> m)
    {

#if QA
        var dest = Path.Combine(Boot.Root, isPptx ? "deck.pdf" : "proof.pdf");
#else
        var dest = PickSave("pdf", "PDF document");
#endif
        if (dest == null)
            return;
        var ps = web.Environment.CreatePrintSettings();
        ps.ShouldPrintBackgrounds = true;
        ps.ShouldPrintHeaderAndFooter = false;
        ps.MarginTop = ps.MarginLeft = ps.MarginRight = ps.MarginBottom = 0;
        ps.PageWidth = Convert.ToDouble(m["width"]) / 96;
        ps.PageHeight = Convert.ToDouble(m["height"]) / 96;
        using (var s = await web.PrintToPdfStreamAsync(ps)) using (var mem = new MemoryStream())
        {
            await s.CopyToAsync(mem);
            byte[] b = mem.ToArray();
            if (b.Length < 20 || Encoding.ASCII.GetString(b, 0, 5) != "%PDF-")
                throw new IOException("Windows did not generate a PDF.");
            Atomic(dest, b, File.Exists(dest));
        }
        Post(new { type = "toast", text = "PDF saved as " + Path.GetFileName(dest) });
    }
    // Each stamp/signature library is an encrypted, account-bound file. Never accept a path from a document.
    void MarkStore(Dictionary<string, object> m)
    {
        string token = Str(m, "token"), action = Str(m, "action"), id = Str(m, "id");
        try
        {
            if (!isPdf || draftFile == null || token.Length > 100 || id.Length > 1024)
                throw new InvalidOperationException("Invalid mark request.");
            string dir = Path.Combine(Boot.Root, "SignatureLibrary");
            Directory.CreateDirectory(dir);
            var entropy = Encoding.UTF8.GetBytes("Folio PDF marks v1");
            var scope = DataProtectionScope.CurrentUser;
            string file = Path.Combine(dir, Boot.Hash(Encoding.UTF8.GetBytes(id)) + ".mark");
            if (action == "list")
            {
                var result = new List<object>();
                int failed = 0;
                foreach (string f in Directory.GetFiles(dir, "*.mark"))
                {
                    try
                    {
                        var clear = ProtectedData.Unprotect(File.ReadAllBytes(f), entropy, scope);
                        var item = json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(clear));
                        result.Add(new { id = Str(item, "id"), bytes = Str(item, "bytes") });
                    }
                    catch
                    {
                        failed++;
                    }
                }
                Post(new { type = "marksResult", token, result, failed });
                return;
            }
            if (String.IsNullOrWhiteSpace(id))
                throw new InvalidDataException("Missing library ID.");
            if (action == "put")
            {
                var bytes = Str(m, "bytes");
                if (bytes.Length > 32000000)
                    throw new IOException("That signature library is too large. Try a smaller image.");
                Check(Convert.FromBase64String(bytes));
                var enc = ProtectedData.Protect(Encoding.UTF8.GetBytes(json.Serialize(new { id, bytes })), entropy, scope);
                Atomic(file, enc, File.Exists(file));
            }
            else if (action == "delete")
            {
                if (File.Exists(file))
                    File.Delete(file);
            }
            else
                throw new InvalidDataException("Unknown library action.");
            Post(new { type = "marksResult", token });
        }
        catch (Exception ex)
        {
            Post(new { type = "marksResult", token, error = ex.GetBaseException().Message });
        }
    }
    // All incoming UI messages arrive on the main thread. Commands taking a path
    // must go through a native picker or match a path just listed on Home.
    async void Receive(string raw)
    {
        string op = "";
        try
        {
            // The bridge accepts only the small, flat message contract used by the editor.
            if (raw.Length > 94000000)
                throw new InvalidDataException("Unsupported editor message.");
            var m = json.Deserialize<Dictionary<string, object>>(raw);
            op = Str(m, "type");
            if (op == "advanced" && isPdf)
            {
                advanced = m.ContainsKey("open") && true.Equals(m["open"]);
                return;
            }
            if (op == "marks")
            {
                MarkStore(m);
                return;
            }
            if (op == "ready")
            {
                if (started)
                    return;
                started = true;
                StartFile();
                return;
            }
            if (op == "changed" && draftFile != null)
            {
                bool wasDirty = dirty;
                dirty = true;
                revision = Convert.ToInt32(m["rev"]);
                if (!wasDirty)
                    UpdateTitle();
                return;
            }
            if (op == "failed")
            {
                CancelSave();
                return;
            }
            if (op == "saveStart" && draftFile != null)
            {
                saveToken = "saving";
                return;
            }
            if (op == "pdf" && draftFile != null && !isPdf)
            {
                if (busy)
                    return;
                busy = true;
                try
                {
                    await Pdf(m);
                }
                finally
                {
                    busy = false;
                    Post(new { type = "printDone" });
                }
                return;
            }
            switch (op)
            {
            case "fileDefaults":
                if (draftFile == null)
                    Post(new { type = "fileDefaults", items = Association.Handlers(), registered = Association.Registered() });
                break;
            case "open":
                Open(draftFile != null);
                break;
            case "openPdf":
                Open(draftFile != null, true);
                break;
            case "home":
                if (draftFile != null)
                    NewWindow("");
                else
                    Home();
                break;
            case "new":
                var key = Str(m, "key");
                if (draftFile != null)
                    NewWindow(key == "slides" ? "--new=slides" : "--new=blank");
                else
                    StartTemplate(key);
                break;
            case "recent":
                var p = Str(m, "path");
                if (draftFile == null && offered.Contains(p))
                    LoadDocument(p, Path.GetDirectoryName(p) == versions || Path.GetDirectoryName(p) == drafts);
                break;
            case "clear":
                if (draftFile != null)
                    break;
                if (File.Exists(recents))
                    File.Delete(recents);
                Home();
                break;
            case "folder":
                // The host selects its own saved file. Never take a path from the renderer.
                string explorer = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe");
                string selection = current != null ? "/select,\"" + current + "\"" : "\"" + Boot.Root + "\"";
                Process.Start(new ProcessStartInfo(explorer, selection) { UseShellExecute = false });
                break;
            case "setup":
                Association.Add();
                Process.Start(
                    new ProcessStartInfo("ms-settings:defaultapps?registeredAppUser=Folio") { UseShellExecute = true });
                break;
            case "unregister":
                if (MessageBox.Show(this,
                                    "Remove Folio from the Start menu and from the list of available default apps? Your " +
                                    "documents and local copies will stay on this PC.",
                                    "Remove Windows integration", MessageBoxButtons.OKCancel,
                                    MessageBoxIcon.Question) == DialogResult.OK)
                {
                    Association.Remove();
                    if (draftFile == null)
                        Home();
                }
                break;
            case "save":
                if (saveToken == "" || draftFile == null)
                    break;
                Save(Convert.FromBase64String(Str(m, "bytes")), Str(m, "as") == "True", Convert.ToInt32(m["rev"]));
                break;
            case "draft":
                if (dirty && draftFile != null && revision == Convert.ToInt32(m["rev"]) && saveToken == "")
                {
                    var data = Convert.FromBase64String(Str(m, "bytes"));
                    Check(data);
                    Atomic(draftFile, data, File.Exists(draftFile));
                    Post(new { type = "drafted", rev = m["rev"] });
                }
                break;
            case "image":
                if (!isPptx || draftFile == null)
                    break;
                var png = Convert.FromBase64String(Str(m, "bytes"));
                if (png.Length > MaxBytes || png.Length < 8 ||
                    !png.Take(8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }))
                    throw new InvalidDataException("Invalid slide image.");
                var img = PickSave("png", "PNG slide");
                if (img != null)
                {
                    Atomic(img, png, File.Exists(img));
                    Post(new { type = "toast", text = "Slide image saved" });
                }
                break;
            case "txt":
                if (isPdf || isPptx || draftFile == null)
                    break;
                var txt = PickSave("txt", "Plain text");
                if (txt != null)
                {
                    Atomic(txt, Encoding.UTF8.GetBytes(Str(m, "text")), File.Exists(txt));
                    Post(new { type = "toast", text = "Text copy saved" });
                }
                break;
            case "close":
                Close();
                break;
#if QA
            case "log":
                Log(Str(m, "text"));
                break;
            case "capture":
                using (var s = File.Create(Path.Combine(Boot.Root, SafeName(Str(m, "name")) + ".png")))
                    await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, s);
                Post(new { type = "captured" });
                break;
            case "finish":
                Log("DONE");
                allowClose = true;
                Close();
                break;
#endif
            }
        }
        catch (Exception ex)
        {
            if (op == "draft")
            {
                Post(new { type = "toast", text = "Could not write the recovery copy. Please save your file." });
                return;
            }
            if (op == "save")
                CancelSave();
            Error(ex.GetBaseException().Message +
                  (op == "save" ? "\n\nYour edits are still open. Try Save As with a different filename." : ""));
            if (op == "ready")
                Home();
        }
    }
#if QA
    static void Log(string s)
    {
        File.AppendAllText(Path.Combine(Boot.Root, "qa.log"), s + Environment.NewLine);
    }
#endif
}
}
