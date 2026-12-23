/* AutoBOQ — PDF Takeoff with the BOQ in the house format, as a Windows app that runs from its own folder with no internet.

   AutoBOQ.exe sits in its folder (D:\AutoBOQ) beside app\ — the takeoff's files and every library they use, put there by
   tools/autoboq/build.ps1 — and keeps its projects in data\ in the same folder (the app's own browser storage). It shows app\ in
   its own window (Windows' WebView2, the Edge engine every Windows 10 / 11 PC has) at https://autoboq.example/: the window answers
   that address itself from the folder, so nothing is fetched from the internet and no drawing or calculation leaves the computer.

   The page asks the dashboards' password each time it is opened (nothing is kept), except on a trusted computer:
   AutoBOQ.exe --trust=<key> keeps that computer's key (the one of the Zameen Developments #trust= link) in this app's own storage,
   checked by the page against its list; AutoBOQ.exe --untrust forgets it.
   A file the app saves (the BOQ Excel, the template, a PDF) is asked for with Windows' Save dialog (Output\ beside the app at first),
   then offered to open. Built by tools/autoboq/build.ps1 with Windows' own C# compiler (C# 5); the WebView2 libraries are inside. */
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("AutoBOQ")]
[assembly: AssemblyProduct("AutoBOQ")]
[assembly: AssemblyDescription("AutoBOQ — drawings and calculations to the BOQ in the house format")]
[assembly: AssemblyCompany("Zameen Developments")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

static class Program {
  public const string Name = "AutoBOQ", Host = "autoboq.example";
  public static readonly string Site = "https://" + Host + "/";
  public static string Home, AppDir, DataDir, BinDir, OutDir, Start, Trust, LastSave;
  public static bool Untrust;
  [STAThread]
  static void Main(string[] args) {
    AppDomain.CurrentDomain.AssemblyResolve += Resolve;
    Home = Path.GetDirectoryName(Path.GetFullPath(Application.ExecutablePath));
    AppDir = Path.Combine(Home, "app"); DataDir = Path.Combine(Home, "data"); BinDir = Path.Combine(DataDir, "bin"); OutDir = Path.Combine(Home, "Output");
    Start = Site + "takeoff/index.html?autoboq";
    foreach (string a in args) {
      if (a.StartsWith("--trust=", StringComparison.OrdinalIgnoreCase)) Trust = a.Substring(8).Trim();
      else if (string.Equals(a, "--untrust", StringComparison.OrdinalIgnoreCase)) Untrust = true;
    }
    Application.EnableVisualStyles();
    Application.SetCompatibleTextRenderingDefault(false);
    if (!File.Exists(Path.Combine(AppDir, "takeoff", "index.html"))) {
      MessageBox.Show("The app's files are missing (the app folder beside AutoBOQ.exe).\n\nRun \"Update AutoBOQ\" in " + Home + " to put them back.", Name, MessageBoxButtons.OK, MessageBoxIcon.Warning);
      return;
    }
    Shortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Name + ".lnk"));
    Run();
  }
  static void Shortcut(string path) {   // a Desktop shortcut, once (deleted by you: not made again)
    string mark = Path.Combine(DataDir, "shortcut.done");
    if (File.Exists(mark)) return;
    try {
      Directory.CreateDirectory(DataDir); File.WriteAllText(mark, path);
      if (File.Exists(path)) return;
      Type t = Type.GetTypeFromProgID("WScript.Shell");
      object sh = Activator.CreateInstance(t);
      object lnk = t.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, sh, new object[] { path });
      Type lt = lnk.GetType();
      lt.InvokeMember("TargetPath", BindingFlags.SetProperty, null, lnk, new object[] { Application.ExecutablePath });
      lt.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, lnk, new object[] { Home });
      lt.InvokeMember("IconLocation", BindingFlags.SetProperty, null, lnk, new object[] { Application.ExecutablePath + ",0" });
      lt.InvokeMember("Description", BindingFlags.SetProperty, null, lnk, new object[] { "AutoBOQ — drawings and calculations to the BOQ" });
      lt.InvokeMember("Save", BindingFlags.InvokeMethod, null, lnk, null);
    } catch (Exception) { }
  }
  static byte[] Res(string name) {
    using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name)) {
      if (s == null) return null;
      MemoryStream m = new MemoryStream(); s.CopyTo(m); return m.ToArray();
    }
  }
  static Assembly Resolve(object sender, ResolveEventArgs e) {   // the WebView2 libraries come from inside the .exe
    string n = new AssemblyName(e.Name).Name;
    if (n != "Microsoft.Web.WebView2.Core" && n != "Microsoft.Web.WebView2.WinForms") return null;
    byte[] b = Res(n + ".dll");
    return b == null ? null : Assembly.Load(b);
  }
  public static void Loader() {   // the native loader must be a file: written into data\bin, again when it changes
    byte[] b = Res("WebView2Loader.dll");
    string f = Path.Combine(BinDir, "WebView2Loader.dll");
    Directory.CreateDirectory(BinDir);
    if (!File.Exists(f) || new FileInfo(f).Length != b.Length) File.WriteAllBytes(f, b);
  }
  public static string Build() {   // the app folder's build (app\autoboq.json), to clear the window's caches when it changes
    try { return File.ReadAllText(Path.Combine(AppDir, "autoboq.json")).GetHashCode().ToString("x8"); } catch (Exception) { return ""; }
  }
  [MethodImpl(MethodImplOptions.NoInlining)]
  static void Run() { Application.Run(new AppForm(false)); }   // (a method of its own: WebView2 is loaded only once Resolve is in place)
}

class AppForm : Form {
  static CoreWebView2Environment Env;
  static readonly HashSet<string> KeepMenu = new HashSet<string> { "cut", "copy", "paste", "pasteAndMatchStyle", "selectAll", "undo", "redo", "emoji" };
  WebView2 web;
  bool trustDone;

  public AppForm(bool popup) {
    Text = Program.Name;
    try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (Exception) { }
    Size = new Size(1280, 820);
    StartPosition = FormStartPosition.CenterScreen;
    if (!popup) WindowState = FormWindowState.Maximized;
    BackColor = Color.FromArgb(0xee, 0xf2, 0xf7);
    web = new WebView2();
    web.Dock = DockStyle.Fill;
    web.DefaultBackgroundColor = BackColor;
    Controls.Add(web);
    if (!popup) Load += async (s, e) => {
      try { await Init(); await Fresh(); web.CoreWebView2.Navigate(Program.Start); }
      catch (Exception ex) {
        MessageBox.Show("This computer needs the Microsoft Edge WebView2 Runtime (free, from Microsoft) to run AutoBOQ.\n\n" + ex.Message, Program.Name, MessageBoxButtons.OK, MessageBoxIcon.Warning);
        Close();
      }
    };
  }

  public async Task Init() {
    if (Env == null) {
      Program.Loader();
      CoreWebView2Environment.SetLoaderDllFolderPath(Program.BinDir);
      Env = await CoreWebView2Environment.CreateAsync(null, Program.DataDir);
    }
    await web.EnsureCoreWebView2Async(Env);
    CoreWebView2 c = web.CoreWebView2;
    c.SetVirtualHostNameToFolderMapping(Program.Host, Program.AppDir, CoreWebView2HostResourceAccessKind.Allow);
    CoreWebView2Settings st = c.Settings;
    st.AreDevToolsEnabled = false;
    st.IsStatusBarEnabled = false;
    st.AreBrowserAcceleratorKeysEnabled = false;   // no view-source, browser print or find bars; the app's own keys still work
    st.AreHostObjectsAllowed = false;
    st.IsGeneralAutofillEnabled = false;
    st.IsPasswordAutosaveEnabled = false;
    c.DocumentTitleChanged += (s, e) => { Text = Program.Name; };
    c.NavigationStarting += (s, e) => { if (!Allowed(e.Uri)) { e.Cancel = true; Outside(e.Uri); } };
    c.FrameNavigationStarting += (s, e) => { if (!Allowed(e.Uri)) e.Cancel = true; };
    c.NewWindowRequested += NewWindow;
    c.ContextMenuRequested += OnMenu;
    c.WindowCloseRequested += (s, e) => Close();
    c.DownloadStarting += OnDownload;
    c.NavigationCompleted += OnLoaded;
  }

  async Task Fresh() {   // a new build of the app folder: the window's copies of the old files are let go (projects are kept)
    string b = Program.Build(), f = Path.Combine(Program.DataDir, "build.txt"), was = "";
    try { was = File.ReadAllText(f); } catch (Exception) { }
    if (b == "" || b == was) return;
    try { await web.CoreWebView2.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.DiskCache | CoreWebView2BrowsingDataKinds.CacheStorage | CoreWebView2BrowsingDataKinds.ServiceWorkers); } catch (Exception) { }
    try { File.WriteAllText(f, b); } catch (Exception) { }
  }

  async void OnLoaded(object sender, CoreWebView2NavigationCompletedEventArgs e) {   // --trust / --untrust: done once, then the page again
    if (trustDone || (Program.Trust == null && !Program.Untrust) || !e.IsSuccess) return;
    trustDone = true;
    string js = Program.Untrust ? "localStorage.removeItem('zd-trusted-computer')" : "localStorage.setItem('zd-trusted-computer', " + JsStr(Program.Trust) + ")";
    try { await web.CoreWebView2.ExecuteScriptAsync(js); web.CoreWebView2.Reload(); } catch (Exception) { }
  }
  static string JsStr(string s) {
    StringBuilder b = new StringBuilder("'");
    foreach (char ch in s ?? "") { if (ch == '\'' || ch == '\\') b.Append('\\').Append(ch); else if (ch < ' ') b.Append(' '); else b.Append(ch); }
    return b.Append("'").ToString();
  }

  static bool Allowed(string u) {
    if (string.IsNullOrEmpty(u)) return true;
    return u.StartsWith(Program.Site, StringComparison.OrdinalIgnoreCase) || u.StartsWith("about:") || u.StartsWith("blob:") || u.StartsWith("data:");
  }
  static void Outside(string u) {   // a link out of the app: in the computer's own browser (or the AutoCAD helper, zd-cad:)
    try {
      Uri x = new Uri(u);
      if (x.Scheme == "https" || x.Scheme == "http" || x.Scheme == "mailto" || x.Scheme == "zd-cad") Process.Start(u);
    } catch (Exception) { }
  }

  void OnDownload(object sender, CoreWebView2DownloadStartingEventArgs e) {   // a file the app saves: Windows' Save dialog, then offered to open
    CoreWebView2Deferral d = e.GetDeferral();
    SynchronizationContext.Current.Post(_ => {
      try {
        string name = Path.GetFileName(e.ResultFilePath);
        using (SaveFileDialog dlg = new SaveFileDialog()) {
          dlg.Title = "Save — " + Program.Name;
          dlg.FileName = name;
          string ext = Path.GetExtension(name);
          dlg.Filter = (string.IsNullOrEmpty(ext) ? "" : ext.TrimStart('.').ToUpperInvariant() + " file (*" + ext + ")|*" + ext + "|") + "All files (*.*)|*.*";
          string dir = Program.LastSave;
          if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir)) { try { Directory.CreateDirectory(Program.OutDir); } catch (Exception) { } dir = Program.OutDir; }
          dlg.InitialDirectory = dir;
          dlg.OverwritePrompt = true;
          if (dlg.ShowDialog(this) != DialogResult.OK) { e.Cancel = true; return; }
          Program.LastSave = Path.GetDirectoryName(dlg.FileName);
          e.ResultFilePath = dlg.FileName;
          e.Handled = true;
          string path = dlg.FileName;
          CoreWebView2DownloadOperation op = e.DownloadOperation;
          op.StateChanged += (s2, e2) => {
            if (op.State != CoreWebView2DownloadState.Completed) return;
            BeginInvoke((Action)(() => {
              if (MessageBox.Show(this, "Saved:\n" + path + "\n\nOpen it now?", Program.Name, MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes) {
                try { Process.Start(new ProcessStartInfo(path) { UseShellExecute = true }); } catch (Exception) { }
              }
            }));
          };
        }
      } catch (Exception) { }
      finally { d.Complete(); }
    }, null);
  }

  async void NewWindow(object sender, CoreWebView2NewWindowRequestedEventArgs e) {   // a print preview or report: a window of this app
    if (!Allowed(e.Uri)) { e.Handled = true; Outside(e.Uri); return; }
    CoreWebView2Deferral d = e.GetDeferral();
    try {
      AppForm f = new AppForm(true);
      if (e.WindowFeatures.HasSize && e.WindowFeatures.Width > 100) f.Size = new Size((int)e.WindowFeatures.Width + 16, (int)e.WindowFeatures.Height + 40);
      f.Show();
      await f.Init();
      e.NewWindow = f.web.CoreWebView2;
      e.Handled = true;
    } catch (Exception) { e.Handled = true; }
    finally { d.Complete(); }
  }

  static void OnMenu(object sender, CoreWebView2ContextMenuRequestedEventArgs e) {   // only cut / copy / paste: no Back, Save as, Print or address
    IList<CoreWebView2ContextMenuItem> m = e.MenuItems;
    for (int i = m.Count - 1; i >= 0; i--) if (!KeepMenu.Contains(m[i].Name)) m.RemoveAt(i);
    if (m.Count == 0) e.Handled = true;
  }
}
