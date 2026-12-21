// Preparar el PC para jugar: qué programas hay abiertos (con ventana y en segundo plano), cuánta memoria usa cada uno, y cerrar los
// que Nimbo le pida. Lo compila windows.js (ensureExe) con el csc.exe que trae Windows y lo lanza gameprep.js UNA vez por pedido:
// hace lo suyo, escribe una línea JSON y termina. No se queda corriendo, no guarda nada y no lee el título de ninguna ventana.
//   procesos.exe list  <pid de Nimbo> <carpeta de los ayudantes de Nimbo>
//   procesos.exe close <pid de Nimbo> <carpeta de los ayudantes> <soft|force>     ← por la entrada, una clave por línea (UTF-8)
//
// Un «programa» es un grupo de procesos: el que abriste y los que ese abrió sin ventana propia (las pestañas de un navegador, lo que
// corre en una terminal). Su clave es la ruta del .exe, en minúsculas. Los que tienen ventana se cierran PIDIÉNDOSELO (WM_CLOSE, lo
// mismo que la X): si alguno pregunta si guardas, se queda abierto esperándote. Solo se termina a la fuerza lo que ya no tiene
// ventana (se escondió junto al reloj o nunca tuvo) o lo que pediste con «force».
// Nunca se toca: Nimbo y sus ayudantes, lo de otra sesión, ni —para terminarlo— nada que viva en la carpeta de Windows (a las
// ventanas del Explorador o de una consola sí se les pide cerrar).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class Procesos {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", SetLastError = true)] static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out int value, int size);
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder s, ref int n);
  [DllImport("kernel32.dll")] static extern bool GetProcessTimes(IntPtr h, out long create, out long exit, out long kernel, out long user);
  [DllImport("kernel32.dll")] static extern bool TerminateProcess(IntPtr h, uint code);
  [DllImport("kernel32.dll")] static extern uint GetCurrentProcessId();
  [DllImport("ntdll.dll")] static extern int NtQuerySystemInformation(int cls, IntPtr buf, int len, out int ret);

  // Una entrada de NtQuerySystemInformation(SystemProcessInformation): la misma tabla de la que leen el Administrador de tareas y
  // System.Diagnostics.Process. De aquí salen, sin abrir ningún proceso, su padre, cuándo nació y su memoria privada (la columna
  // «Memoria» del Administrador de tareas). Solo se declara hasta donde se usa.
  [StructLayout(LayoutKind.Sequential)]
  struct SPI {
    public uint Next, Threads;
    public long PrivateWs, Spare2, Spare3, CreateTime, UserTime, KernelTime;
    public ushort NameLen, NameMax; public IntPtr Name;
    public int BasePriority; public IntPtr Pid, ParentPid;
    public uint Handles, Session;
    public UIntPtr PageDir, PeakVirtual, Virtual; public uint PageFaults; public UIntPtr PeakWs, Ws;
  }

  [StructLayout(LayoutKind.Sequential)] struct RECT { public int left, top, right, bottom; }

  const int GWL_STYLE = -16, GWL_EXSTYLE = -20;
  const int WS_DISABLED = 0x8000000, WS_EX_TOOLWINDOW = 0x80, WS_EX_APPWINDOW = 0x40000, WS_EX_NOACTIVATE = 0x8000000;
  const uint GW_OWNER = 4, WM_CLOSE = 0x10;
  const uint QUERY = 0x1000, TERMINATE = 0x0001; // PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_TERMINATE

  class P {
    public uint pid, ppid; public long create, mem; public string name = "", path = "";
    public bool own, sys, shell, console; // de Nimbo · vive en la carpeta de Windows · es el Explorador · consola o intérprete de Windows
    public List<IntPtr> wins = new List<IntPtr>();
    public int ui; // otras ventanas suyas a la vista (un cuadro de «¿guardar?», un aviso)
    public P root;
  }
  class G {
    public string key, path; public bool sys;
    public List<P> members = new List<P>(), roots = new List<P>();
    public List<IntPtr> wins = new List<IntPtr>();
    public long mem; public int ui;
  }
  class Snap { public Dictionary<uint, P> procs = new Dictionary<uint, P>(); public Dictionary<string, G> groups = new Dictionary<string, G>(); public long vm; }

  static string WIN = Environment.GetFolderPath(Environment.SpecialFolder.Windows).TrimEnd('\\') + "\\";
  // El antitrampas de los juegos: si se le termina algo, el juego no abre hasta reiniciar el PC. Se trata como lo de Windows
  // (nunca se termina), aunque lo haya abierto otro programa.
  static readonly string[] GUARDED = { "\\riot vanguard\\", "\\easyanticheat", "\\battleye\\", "\\faceit" };
  static bool Guarded(string path) { foreach (var g in GUARDED) if (path.IndexOf(g, StringComparison.OrdinalIgnoreCase) >= 0) return true; return false; }
  static uint nimbo = 0; static string binDir = "";
  // Consolas e intérpretes de Windows: lo que abren es de quien los abrió (lo que corre en la terminal de un editor es del editor)
  static readonly HashSet<string> CONSOLES = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "cmd.exe", "powershell.exe", "conhost.exe", "wsl.exe", "wslhost.exe" };

  static string PathOf(uint pid) {
    string p = "";
    IntPtr h = OpenProcess(QUERY, false, pid);
    if (h != IntPtr.Zero) {
      var sb = new StringBuilder(1024); int n = sb.Capacity;
      if (QueryFullProcessImageName(h, 0, sb, ref n)) p = sb.ToString();
      CloseHandle(h);
    }
    return p;
  }

  // Las mismas reglas que ventanas.cs (las de Alt+Tab): visible, sin dueño, que no sea de herramientas, que Windows no la tenga
  // escondida y con título. ponytail: una ventana en otro escritorio virtual cuenta como «sin ventana»; IVirtualDesktopManager si importa.
  static bool IsAppWindow(IntPtr h) {
    if (!IsWindowVisible(h) || GetWindow(h, GW_OWNER) != IntPtr.Zero) return false;
    int ex = GetWindowLong(h, GWL_EXSTYLE);
    if ((ex & WS_EX_TOOLWINDOW) != 0 && (ex & WS_EX_APPWINDOW) == 0) return false;
    if ((ex & WS_EX_NOACTIVATE) != 0 && (ex & WS_EX_APPWINDOW) == 0) return false;
    int cloaked; if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return false;
    var t = new StringBuilder(8); if (GetWindowText(h, t, 8) == 0) return false;
    var c = new StringBuilder(64); GetClassName(h, c, 64);
    string cls = c.ToString();
    return cls != "Progman" && cls != "Shell_TrayWnd" && cls != "Shell_SecondaryTrayWnd";
  }

  // Una ventana a la vista que no cuenta como «programa abierto» (no sale en Alt+Tab): un cuadro de «¿guardar?» cuyo dueño se
  // escondió, un aviso. Mientras un programa tenga una, no está «escondido junto al reloj» y no se le termina por eso.
  static bool Showing(IntPtr h) {
    if (!IsWindowVisible(h)) return false;
    int ex = GetWindowLong(h, GWL_EXSTYLE);
    if ((ex & (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE)) != 0) return false;
    int cloaked; if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return false;
    RECT r; return GetWindowRect(h, out r) && r.right - r.left > 1 && r.bottom - r.top > 1;
  }

  static P Parent(Snap s, P p) {
    P q;
    if (p.ppid == 0 || p.ppid == p.pid || !s.procs.TryGetValue(p.ppid, out q)) return null;
    return q.create <= p.create ? q : null; // Windows reutiliza los números: un «padre» más joven que el hijo es otro proceso
  }
  static bool Under(Snap s, P p, uint ancestor) {
    for (int i = 0; p != null && i < 64; i++) { if (p.pid == ancestor) return true; p = Parent(s, p); }
    return false;
  }
  // De quién es este proceso: sube por sus padres hasta uno con ventana propia o hasta que el padre sea el Explorador, Nimbo, algo
  // de Windows que no sea una consola, o ya no exista.
  static P RootOf(Snap s, P p, int depth) {
    if (p.root != null) return p.root;
    P q = depth < 64 && p.wins.Count == 0 ? Parent(s, p) : null;
    if (q == null || q.own || q.shell || (q.sys && !q.console)) return p.root = p;
    return p.root = RootOf(s, q, depth + 1);
  }

  static Snap Take() {
    var s = new Snap();
    int session = Process.GetCurrentProcess().SessionId, size = 1 << 20, ret;
    IntPtr buf = Marshal.AllocHGlobal(size);
    try {
      int st;
      while ((st = NtQuerySystemInformation(5, buf, size, out ret)) == unchecked((int)0xC0000004) && size < (64 << 20)) { // «te quedó corto»
        Marshal.FreeHGlobal(buf); size = Math.Max(size * 2, ret + 65536); buf = Marshal.AllocHGlobal(size);
      }
      if (st != 0) throw new InvalidOperationException("procesos"); // sin la tabla no se sabe nada: mejor decirlo que dar todo por cerrado
      for (long off = 0; ; ) {
        IntPtr at = new IntPtr(buf.ToInt64() + off);
        var e = (SPI)Marshal.PtrToStructure(at, typeof(SPI));
        string name = e.Name != IntPtr.Zero && e.NameLen > 0 ? Marshal.PtrToStringUni(e.Name, e.NameLen / 2) : "";
        // La máquina virtual de WSL (y de Docker) no es de tu sesión y no se deja abrir: solo se mira cuánto ocupa
        if (name.StartsWith("vmmem", StringComparison.OrdinalIgnoreCase)) s.vm += Math.Max(e.PrivateWs, (long)e.Ws.ToUInt64());
        uint pid = (uint)e.Pid.ToInt64();
        if (e.Session == (uint)session && pid != 0)
          s.procs[pid] = new P { pid = pid, ppid = (uint)e.ParentPid.ToInt64(), create = e.CreateTime, mem = e.PrivateWs, name = name };
        if (e.Next == 0) break;
        off += e.Next;
      }
    } finally { Marshal.FreeHGlobal(buf); }

    uint me = GetCurrentProcessId();
    string shellPath = WIN + "explorer.exe", nimboPath = "";
    foreach (var p in s.procs.Values) {
      p.path = PathOf(p.pid);
      p.sys = p.path == "" || p.path.StartsWith(WIN, StringComparison.OrdinalIgnoreCase) || Guarded(p.path); // sin ruta (no se deja abrir) = intocable
      p.shell = string.Equals(p.path, shellPath, StringComparison.OrdinalIgnoreCase);
      p.console = p.sys && CONSOLES.Contains(p.name);
    }
    P n; if (nimbo != 0 && s.procs.TryGetValue(nimbo, out n)) nimboPath = n.path;
    foreach (var p in s.procs.Values)
      p.own = p.pid == me || (binDir != "" && p.path.StartsWith(binDir, StringComparison.OrdinalIgnoreCase))
        || (nimboPath != "" && string.Equals(p.path, nimboPath, StringComparison.OrdinalIgnoreCase) && Under(s, p, nimbo));

    EnumWindows((h, l) => {
      uint pid; GetWindowThreadProcessId(h, out pid);
      P p; if (!s.procs.TryGetValue(pid, out p)) return true;
      if (!IsAppWindow(h)) { if (!p.own && Showing(h)) p.ui++; return true; }
      // Apps de la Tienda: la ventana es de ApplicationFrameHost; el programa de verdad es su ventana hija de otro proceso
      if (p.path.EndsWith("\\ApplicationFrameHost.exe", StringComparison.OrdinalIgnoreCase)) {
        P real = null;
        EnumChildWindows(h, (c, l2) => { uint p2; GetWindowThreadProcessId(c, out p2); if (p2 != pid && s.procs.TryGetValue(p2, out real)) return false; return true; }, IntPtr.Zero);
        if (real == null) return true;
        p = real;
      }
      // Ventanas que son de un proceso ayudante (Steam: steamwebhelper.exe): cuentan para el programa que lo abrió
      for (int up = 0; up < 3 && p.name.IndexOf("helper", StringComparison.OrdinalIgnoreCase) >= 0; up++) {
        P q = Parent(s, p);
        if (q == null || q.own || q.sys) break;
        p = q;
      }
      if (!p.own) p.wins.Add(h);
      return true;
    }, IntPtr.Zero);

    foreach (var p in s.procs.Values) {
      if (p.own) continue;
      P r = RootOf(s, p, 0);
      if (r.own || r.path == "") continue;
      string key = r.path.ToLowerInvariant();
      G g;
      if (!s.groups.TryGetValue(key, out g)) s.groups[key] = g = new G { key = key, path = r.path, sys = r.sys };
      if (r == p) g.roots.Add(p);
      g.members.Add(p);
      g.mem += p.mem;
      g.ui += p.ui;
      g.wins.AddRange(p.wins);
    }
    return s;
  }

  static bool CanEnd(P p) {
    IntPtr h = OpenProcess(TERMINATE, false, p.pid);
    if (h == IntPtr.Zero) return false;
    CloseHandle(h);
    return true;
  }
  /** Termina los procesos del grupo (los que abriste primero). Nunca los de Windows; y solo si siguen siendo los mismos que se vieron. → ¿alguno no se dejó? */
  static bool End(G g) {
    bool denied = false;
    var order = new List<P>(g.roots);
    foreach (var p in g.members) if (!g.roots.Contains(p)) order.Add(p);
    foreach (var p in order) {
      if (p.sys || p.own) continue;
      IntPtr h = OpenProcess(TERMINATE | QUERY, false, p.pid);
      if (h == IntPtr.Zero) { if (Marshal.GetLastWin32Error() == 5) denied = true; continue; } // 5 = acceso denegado (corre como administrador); otra cosa = ya no está
      long c, x, k, u;
      if (GetProcessTimes(h, out c, out x, out k, out u) && c == p.create) TerminateProcess(h, 1);
      CloseHandle(h);
    }
    return denied;
  }

  static string Esc(string s) {
    var sb = new StringBuilder(s.Length + 8);
    foreach (char ch in s) {
      if (ch == '"' || ch == '\\') { sb.Append('\\').Append(ch); }
      else if (ch < 0x20) sb.Append("\\u").Append(((int)ch).ToString("x4"));
      else sb.Append(ch);
    }
    return sb.ToString();
  }
  static string Desc(string path) {
    try { var v = FileVersionInfo.GetVersionInfo(path); return ((v.FileDescription ?? "").Trim() != "" ? v.FileDescription : v.ProductName ?? "").Trim(); } catch { return ""; }
  }

  static string List() {
    var s = Take();
    var sb = new StringBuilder("{\"vm\":").Append(s.vm).Append(",\"apps\":[");
    bool first = true;
    foreach (var g in s.groups.Values) {
      if (g.sys && g.wins.Count == 0) continue; // lo de Windows sin ventana no es tuyo de cerrar
      bool locked = !g.sys; // «no se deja»: ninguno de los que abriste se puede terminar (corre como administrador)
      foreach (var r in g.roots) if (!r.sys && CanEnd(r)) { locked = false; break; }
      if (locked && g.wins.Count == 0) continue;
      if (!first) sb.Append(',');
      first = false;
      sb.Append("{\"k\":\"").Append(Esc(g.key)).Append("\",\"p\":\"").Append(Esc(g.path)).Append("\",\"d\":\"").Append(Esc(Desc(g.path)))
        .Append("\",\"m\":").Append(g.mem).Append(",\"w\":").Append(g.wins.Count).Append(",\"n\":").Append(g.members.Count)
        .Append(",\"s\":").Append(g.sys ? "true" : "false").Append(",\"l\":").Append(locked ? "true" : "false").Append('}');
    }
    return sb.Append("]}").ToString();
  }

  // Cuánto se espera: a que una ventana a la que se le pidió cerrar se cierre (WAIT), y a que un programa que ya cerró su ventana
  // termine por su cuenta antes de darlo por «escondido junto al reloj» (GRACE: un navegador tarda un par de segundos en guardar).
  const int WAIT = 10000, GRACE = 4000, STEP = 250;
  static bool Disabled(IntPtr h) { return (GetWindowLong(h, GWL_STYLE) & WS_DISABLED) != 0; }
  static bool AllDisabled(G g) { foreach (var h in g.wins) if (!Disabled(h)) return false; return true; }

  static string Close(HashSet<string> keys, bool force) {
    var s = Take();
    var denied = new HashSet<string>(); var ended = new Dictionary<string, int>(); var noWin = new Dictionary<string, int>();
    foreach (var key in keys) {
      G g; if (!s.groups.TryGetValue(key, out g)) continue;
      foreach (var h in g.wins) {
        if (Disabled(h)) continue; // tiene un cuadro abierto encima (¿guardar?): eso es contigo
        if (!PostMessage(h, WM_CLOSE, IntPtr.Zero, IntPtr.Zero) && Marshal.GetLastWin32Error() == 5) denied.Add(key);
      }
      if (!g.sys && (force || g.wins.Count == 0)) { if (End(g)) denied.Add(key); ended[key] = 1; }
    }
    for (int t = STEP; ; t += STEP) {
      Thread.Sleep(STEP);
      s = Take();
      bool closing = false, settling = false;
      foreach (var key in keys) {
        G g; if (!s.groups.TryGetValue(key, out g)) continue; // ya no está
        if (g.wins.Count > 0 || g.ui > 0) {
          noWin.Remove(key);
          // Sigue con algo a la vista: se le espera, salvo que no se deje o que ya esté preguntando algo (su ventana queda bloqueada
          // tras el cuadro). Nunca se termina aquí: lo que está a la vista puede ser un «¿guardar?».
          if (!denied.Contains(key) && !(g.wins.Count > 0 && AllDisabled(g))) closing = true;
          continue;
        }
        if (g.sys) continue; // el Explorador sin carpetas abiertas: así se queda
        if (!noWin.ContainsKey(key)) noWin[key] = t;
        int tries; ended.TryGetValue(key, out tries);
        if (tries >= 3) continue; // vuelve a abrirse solo: no se le insiste
        if (tries > 0 || t - noWin[key] >= GRACE) { if (End(g)) denied.Add(key); ended[key] = tries + 1; }
        settling = true;
      }
      if (!settling && (!closing || t >= WAIT)) break;
      if (t >= WAIT + GRACE + 2000) break;
    }
    Thread.Sleep(400);
    s = Take();
    var sb = new StringBuilder("{\"closed\":[");
    bool first = true;
    foreach (var key in keys) {
      G g; s.groups.TryGetValue(key, out g);
      // closed = ya no está (o era de Windows y se quedó sin ventanas) · open = sigue con algo a la vista · denied = no se deja
      // (administrador) · back = se terminó y volvió a abrirse sola
      string st = g == null || (g.sys && g.wins.Count == 0) ? "closed" : denied.Contains(key) ? "denied" : g.wins.Count > 0 || g.ui > 0 ? "open" : "back";
      if (!first) sb.Append(',');
      first = false;
      sb.Append("{\"k\":\"").Append(Esc(key)).Append("\",\"st\":\"").Append(st).Append("\"}");
    }
    return sb.Append("]}").ToString();
  }

  static int Main(string[] args) {
    // Entrada y salida directas (sin consola: Nimbo lo lanza sin ventana y Console.OutputEncoding fallaría)
    var output = new System.IO.StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
    try {
      if (args.Length < 3) return 2;
      uint.TryParse(args[1], out nimbo);
      binDir = args[2].TrimEnd('\\') + "\\";
      if (args[0] == "list") output.Write(List() + "\n");
      else if (args[0] == "close" && args.Length >= 4) {
        var keys = new HashSet<string>();
        var input = new System.IO.StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
        string line;
        while ((line = input.ReadLine()) != null) { line = line.Trim().ToLowerInvariant(); if (line != "") keys.Add(line); }
        output.Write(Close(keys, args[3] == "force") + "\n");
      } else return 2;
      output.Flush();
      return 0;
    } catch (Exception e) {
      try { output.Write("{\"error\":\"" + Esc(e.GetType().Name) + "\"}\n"); output.Flush(); } catch { }
      return 1;
    }
  }
}
