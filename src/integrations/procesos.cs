// Preparar el PC para jugar: qué programas hay abiertos (con ventana y en segundo plano), cuánta memoria usa cada uno, y cerrar los
// que Nimbo le pida. Lo compila windows.js (ensureExe) con el csc.exe que trae Windows y lo lanza gameprep.js UNA vez por pedido:
// hace lo suyo, escribe una línea JSON y termina. No se queda corriendo, no guarda nada y no lee el título de ninguna ventana.
//   procesos.exe list  <pid de Nimbo> <carpeta de los ayudantes de Nimbo>
//   procesos.exe close <pid de Nimbo> <carpeta de los ayudantes>     ← por la entrada (UTF-8), una línea por programa:
//                                                                       <ask|end|kill> TAB <clave> [TAB <pid:nacimiento,pid:nacimiento…>]
//
// Un «programa» es un grupo de procesos: el que abriste y los que ese abrió sin ventana propia (las pestañas de un navegador, lo que
// corre en una terminal). Su clave es la ruta del .exe, en minúsculas. Lo que se hace con cada uno lo dice su verbo:
//   ask   Se le PIDE cerrar (WM_CLOSE, lo mismo que la X) y se le espera. NUNCA se le termina: si pregunta si guardas queda «open»,
//         y si cerró su ventana pero sigue vivo (se escondió junto al reloj, o sigue guardando) queda «hidden».
//   end   Lo de segundo plano: si no tiene nada a la vista se termina de una; si resulta que sí tiene, se le trata como «ask».
//   kill  Se termina sin pedir («Forzar cierre», «Cerrar del todo»). Con la lista de procesos que devolvió el cierre anterior,
//         termina ESOS y no «lo que ahora tenga esa ruta».
// Lo pedido se congela en la primera foto: esos procesos (número + cuándo nacieron) y lo que cuelga de ellos sin ventana propia. No
// cae otro proceso del mismo .exe que corre aparte, ni se da por cerrado uno que al esconderse pasó a colgar de otro programa.
// Nunca se toca: Nimbo, sus ayudantes y quien lo abrió, lo de otra sesión, ni —para terminarlo— nada que viva en la carpeta de
// Windows ni el antitrampas de los juegos (a las carpetas del Explorador y a las consolas sí se les pide cerrar).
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
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowPlacement(IntPtr h, ref WINDOWPLACEMENT p);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromRect(ref RECT r, uint flags);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr mon, ref MONITORINFO info);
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
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool TerminateProcess(IntPtr h, uint code);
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
  [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int size; public RECT monitor, work; public uint flags; }
  [StructLayout(LayoutKind.Sequential)] struct WINDOWPLACEMENT { public int length, flags, showCmd, minX, minY, maxX, maxY; public RECT normal; }

  // Los escritorios virtuales de Windows (interfaz documentada): para saber si una ventana «escondida» lo está por vivir en otro
  [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("a5cd92ff-29be-454c-8d04-d82879fb3f1b")]
  interface IVirtualDesktopManager {
    [PreserveSig] int IsWindowOnCurrentVirtualDesktop(IntPtr h, out int on);
    [PreserveSig] int GetWindowDesktopId(IntPtr h, out Guid id);
    [PreserveSig] int MoveWindowToDesktop(IntPtr h, ref Guid id);
  }
  [ComImport, Guid("aa509086-5ca9-4c25-8f95-589d3c07b48a")] class VirtualDesktopManager { }
  static IVirtualDesktopManager desks; static bool desksTried;

  const int GWL_STYLE = -16, GWL_EXSTYLE = -20;
  const int WS_DISABLED = 0x8000000, WS_EX_TOOLWINDOW = 0x80, WS_EX_APPWINDOW = 0x40000, WS_EX_NOACTIVATE = 0x8000000;
  const uint GW_OWNER = 4, WM_CLOSE = 0x10;
  const uint QUERY = 0x1000, TERMINATE = 0x0001; // PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_TERMINATE

  class P {
    public uint pid, ppid; public long create, mem; public string name = "", path = "";
    public bool own, sys, shell, console; // de Nimbo · vive en la carpeta de Windows · es el Explorador · consola o intérprete de Windows
    public List<IntPtr> wins = new List<IntPtr>();
    public int ui; // otras ventanas suyas a la vista (un cuadro de «¿guardar?», un aviso)
    public bool full; // tiene una ventana a pantalla completa (seguramente es el juego)
    public P root;
  }
  class G {
    public string key, path; public bool sys;
    public List<P> members = new List<P>(), roots = new List<P>();
    public List<IntPtr> wins = new List<IntPtr>();
    public long mem; public int ui; public bool full;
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

  static string ClassOf(IntPtr h) { var c = new StringBuilder(64); GetClassName(h, c, 64); return c.ToString(); }

  // ¿Windows la tiene escondida (cloaked)? Una ventana en OTRO escritorio virtual no cuenta como escondida: es una ventana de verdad,
  // con lo que tenga sin guardar, solo que no está en este (hasta la 0.9.68 contaba como «sin ventana» y se podía terminar sin
  // preguntar). Las ventanas «fantasma» de las apps de la Tienda dicen estar en ESTE escritorio (medido en Windows 11 26300): esas sí.
  static bool Hidden(IntPtr h) {
    int c; if (DwmGetWindowAttribute(h, 14, out c, 4) != 0 || c == 0) return false;
    if (c != 2) return true; // 2 = la escondió Windows (otro escritorio, o fantasma); 1 y 4 = la escondió su propio programa
    if (!desksTried) { desksTried = true; try { desks = (IVirtualDesktopManager)new VirtualDesktopManager(); } catch { desks = null; } }
    if (desks != null) {
      try { int on; Guid id; return !(desks.IsWindowOnCurrentVirtualDesktop(h, out on) == 0 && on == 0 && desks.GetWindowDesktopId(h, out id) == 0 && id != Guid.Empty); } catch { }
    }
    string cls = ClassOf(h); // sin el servicio de escritorios: solo las fantasma de la Tienda se dan por escondidas (ante la duda, es una ventana)
    return cls == "ApplicationFrameWindow" || cls == "Windows.UI.Core.CoreWindow";
  }

  // Las mismas reglas que Alt+Tab: visible, sin dueño (o con dueño pero marcada como ventana de programa), que no sea de herramientas,
  // que Windows no la tenga escondida y con título (solo se mira si tiene: no se lee).
  static bool IsAppWindow(IntPtr h) {
    if (!IsWindowVisible(h)) return false;
    int ex = GetWindowLong(h, GWL_EXSTYLE);
    if (GetWindow(h, GW_OWNER) != IntPtr.Zero && (ex & WS_EX_APPWINDOW) == 0) return false;
    if ((ex & WS_EX_TOOLWINDOW) != 0 && (ex & WS_EX_APPWINDOW) == 0) return false;
    if ((ex & WS_EX_NOACTIVATE) != 0 && (ex & WS_EX_APPWINDOW) == 0) return false;
    if (Hidden(h)) return false;
    var t = new StringBuilder(8); if (GetWindowText(h, t, 8) == 0) return false;
    string cls = ClassOf(h);
    return cls != "Progman" && cls != "Shell_TrayWnd" && cls != "Shell_SecondaryTrayWnd";
  }

  // ¿Ocupa un monitor entero sin estar maximizada? Así son los juegos (pantalla completa o «sin bordes»). Minimizada, se mira dónde
  // quedaría al restaurarla. Solo sirve para que su programa venga SIN marcar: lo que está a pantalla completa suele ser el juego.
  static bool Full(IntPtr h) {
    RECT r;
    var mi = new MONITORINFO(); mi.size = Marshal.SizeOf(typeof(MONITORINFO));
    if (IsIconic(h)) {
      var wp = new WINDOWPLACEMENT(); wp.length = Marshal.SizeOf(typeof(WINDOWPLACEMENT));
      if (!GetWindowPlacement(h, ref wp) || (wp.flags & 2) != 0) return false; // 2 = al restaurarla queda maximizada
      r = wp.normal;
      // Esa posición viene medida desde el área de trabajo del monitor principal (sin la barra de tareas si está arriba o a la izquierda)
      var zero = new RECT { right = 1, bottom = 1 };
      if (GetMonitorInfo(MonitorFromRect(ref zero, 1), ref mi)) { r.left += mi.work.left; r.right += mi.work.left; r.top += mi.work.top; r.bottom += mi.work.top; }
    } else if (IsZoomed(h) || !GetWindowRect(h, out r)) return false;
    IntPtr mon = MonitorFromRect(ref r, 2); // el monitor donde está (o el más cercano)
    if (mon == IntPtr.Zero || !GetMonitorInfo(mon, ref mi)) return false;
    return r.left <= mi.monitor.left && r.top <= mi.monitor.top && r.right >= mi.monitor.right && r.bottom >= mi.monitor.bottom;
  }

  // Una ventana a la vista que no cuenta como «programa abierto» (no sale en Alt+Tab): un cuadro de «¿guardar?» cuyo dueño se
  // escondió, un aviso. Mientras un programa tenga una, no está «escondido junto al reloj» y no se le termina por eso.
  static bool Showing(IntPtr h) {
    if (!IsWindowVisible(h)) return false;
    int ex = GetWindowLong(h, GWL_EXSTYLE);
    if ((ex & (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE)) != 0) return false;
    if (Hidden(h)) return false;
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
  // ¿q es de r? r mismo, o algo que cuelga de él sin que haya en medio otro programa (con las reglas de RootOf: uno con ventana
  // propia, o abierto por algo de Windows que no es una consola, ya es otro programa). No mira si r sigue siendo «raíz»: un programa
  // que se esconde junto al reloj pasa a colgar de quien lo abrió, y sigue siendo el mismo que se pidió cerrar.
  static bool Owns(Snap s, P r, P q) {
    for (int i = 0; i < 64; i++) {
      if (q == r) return true;
      if (q.wins.Count > 0) return false;
      P up = Parent(s, q);
      if (up == null || up.own || up.shell || (up.sys && !up.console)) return false;
      q = up;
    }
    return false;
  }
  static bool OwnsAny(Snap s, List<P> roots, P q) { foreach (var r in roots) if (Owns(s, r, q)) return true; return false; }
  // Lo que estos procesos (y lo que cuelga de ellos) tienen a la vista que no es ventana de programa: un «¿guardar?», un aviso
  static int UiOf(Snap s, List<P> roots) {
    int n = 0;
    foreach (var q in s.procs.Values) if (q.ui > 0 && !q.own && OwnsAny(s, roots, q)) n += q.ui;
    return n;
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
        // («vmmemWSL» en Windows 11, «vmmem» antes; la Zona de pruebas de Windows usa otros nombres y wsl --shutdown no la apaga)
        if (name.Equals("vmmemWSL", StringComparison.OrdinalIgnoreCase) || name.Equals("vmmem", StringComparison.OrdinalIgnoreCase)) s.vm += Math.Max(e.PrivateWs, (long)e.Ws.ToUInt64());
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
    // Quien abrió a Nimbo (una terminal, un lanzador) tampoco se ofrece: cerrarlo se llevaría a Nimbo a medio cierre. El Explorador no cuenta.
    if (nimbo != 0 && s.procs.TryGetValue(nimbo, out n)) { int up = 0; for (P a = Parent(s, n); a != null && up < 16; a = Parent(s, a), up++) if (!a.shell) a.own = true; }

    EnumWindows((h, l) => {
      uint pid; GetWindowThreadProcessId(h, out pid);
      P p; if (!s.procs.TryGetValue(pid, out p)) return true;
      // Del Explorador solo cuentan sus carpetas: lo demás suyo (una copia de archivos en marcha, un cuadro de propiedades) ni se cuenta ni se cierra
      if (p.shell) { if (IsAppWindow(h) && ClassOf(h) == "CabinetWClass") p.wins.Add(h); return true; }
      if (!IsAppWindow(h)) { if (!p.own && Showing(h)) p.ui++; return true; }
      // Apps de la Tienda: la ventana es de ApplicationFrameHost; el programa de verdad es su ventana hija de otro proceso
      if (p.path.EndsWith("\\ApplicationFrameHost.exe", StringComparison.OrdinalIgnoreCase)) {
        P real = null;
        EnumChildWindows(h, (c, l2) => { uint p2; GetWindowThreadProcessId(c, out p2); if (p2 != pid && s.procs.TryGetValue(p2, out real)) return false; return true; }, IntPtr.Zero);
        // ponytail: una app de la Tienda minimizada cuyo contenido Windows ya despegó del marco queda como «sin ventana» (segundo
        // plano, sin marcar). Emparejar marco y contenido pediría leer títulos; si molesta, se hace con la propiedad del paquete.
        if (real == null) return true;
        p = real;
      }
      // Ventanas que son de un proceso ayudante (Steam: steamwebhelper.exe): cuentan para el programa que lo abrió
      for (int up = 0; up < 3 && p.name.IndexOf("helper", StringComparison.OrdinalIgnoreCase) >= 0; up++) {
        P q = Parent(s, p);
        if (q == null || q.own || q.sys) break;
        p = q;
      }
      if (!p.own) { p.wins.Add(h); if (Full(h)) p.full = true; }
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
      if (p.full) g.full = true;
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

  // Lo que se pidió cerrar, congelado en la primera foto: ESTOS procesos (número + cuándo nacieron) y no «lo que más tarde tenga esa
  // ruta». Así no cae otro proceso del mismo .exe que corría aparte, ni se da por cerrado uno que al esconderse pasó a colgar de otro.
  class T {
    public string key, verb; public bool sys, asked, ended, denied;
    public long endedOn; public int quietAt = -1, count = -1; // cuándo se le terminó · desde cuándo no tiene nada a la vista · cuántos procesos le quedaban
    public List<KeyValuePair<uint, long>> roots = new List<KeyValuePair<uint, long>>();
  }
  /** Los procesos congelados de t que siguen vivos (los mismos: mismo número y misma hora de nacimiento). */
  static List<P> Alive(Snap s, T t) {
    var l = new List<P>();
    foreach (var r in t.roots) { P p; if (s.procs.TryGetValue(r.Key, out p) && p.create == r.Value) l.Add(p); }
    return l;
  }
  static bool SameExe(P a, P b) { return string.Equals(a.path, b.path, StringComparison.OrdinalIgnoreCase); }
  /** Lo que se termina con estos procesos: ellos, lo que cuelga de ellos sin ventana propia, y los del mismo .exe que nacieron de ellos. */
  static List<P> Tree(Snap s, List<P> roots) {
    var all = new List<P>(roots);
    foreach (var q in s.procs.Values) {
      if (q.own || all.Contains(q)) continue;
      if (OwnsAny(s, roots, q)) { all.Add(q); continue; }
      foreach (var r in roots) if (SameExe(q, r) && Under(s, q, r.pid)) { all.Add(q); break; }
    }
    return all;
  }
  /** Termina los procesos de t (primero los que abriste). Nunca lo de Windows ni lo de Nimbo; y solo si siguen siendo los mismos que se vieron. */
  static void End(Snap s, T t) {
    t.ended = true; t.endedOn = DateTime.UtcNow.ToFileTimeUtc();
    foreach (var p in Tree(s, Alive(s, t))) {
      if (p.sys || p.own) continue;
      IntPtr h = OpenProcess(TERMINATE | QUERY, false, p.pid);
      if (h == IntPtr.Zero) { if (Marshal.GetLastWin32Error() == 5) t.denied = true; continue; } // 5 = acceso denegado (corre como administrador); otra cosa = ya no está
      long c, x, k, u;
      if (GetProcessTimes(h, out c, out x, out k, out u) && c == p.create && !TerminateProcess(h, 1) && Marshal.GetLastWin32Error() == 5) t.denied = true;
      CloseHandle(h);
    }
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
        .Append("\",\"m\":").Append(g.mem).Append(",\"w\":").Append(g.wins.Count).Append(",\"u\":").Append(g.ui).Append(",\"f\":").Append(g.full ? "true" : "false").Append(",\"n\":").Append(g.members.Count)
        .Append(",\"s\":").Append(g.sys ? "true" : "false").Append(",\"l\":").Append(locked ? "true" : "false").Append('}');
    }
    return sb.Append("]}").ToString();
  }

  // Cuánto se espera: a que una ventana a la que se le pidió cerrar se cierre (WAIT); a que un programa que ya cerró su ventana
  // termine de salir por su cuenta antes de decir que «se escondió» (GRACE: un navegador tarda un par de segundos en guardar, y
  // mientras le sigan quedando cada vez menos procesos se le sigue esperando); y a que uno al que se le terminó desaparezca (KILL).
  const int WAIT = 10000, GRACE = 4000, KILL = 2000, STEP = 250;
  static bool Disabled(IntPtr h) { return (GetWindowLong(h, GWL_STYLE) & WS_DISABLED) != 0; }

  /** Congela lo pedido en una línea «verbo TAB clave [TAB pid:nacimiento,…]» y hace lo primero: pedir cerrar o terminar. → null si ya no está */
  static T Start(Snap s, string verb, string key, string ids) {
    var roots = new List<P>();
    if (ids != "") {
      // Los mismos procesos que dejó el cierre anterior: tienen que seguir siendo ellos y ser de ese programa
      foreach (var part in ids.Split(',')) {
        var a = part.Split(':'); uint pid; long create; P p;
        if (a.Length == 2 && uint.TryParse(a[0], out pid) && long.TryParse(a[1], out create) && s.procs.TryGetValue(pid, out p)
          && p.create == create && !p.own && p.path.ToLowerInvariant() == key && !roots.Contains(p)) roots.Add(p);
      }
    } else {
      G g; if (!s.groups.TryGetValue(key, out g)) return null;
      // Si el programa tiene algo a la vista, lo pedido son SUS procesos con algo a la vista: otro del mismo .exe que corre aparte
      // y sin ventana (un script en segundo plano) no es lo que estás viendo
      foreach (var r in g.roots) if (r.wins.Count > 0 || UiOf(s, new List<P> { r }) > 0) roots.Add(r);
      if (roots.Count == 0) roots.AddRange(g.roots);
    }
    if (roots.Count == 0) return null;
    var t = new T { key = key, verb = verb, sys = roots[0].sys };
    foreach (var r in roots) t.roots.Add(new KeyValuePair<uint, long>(r.pid, r.create));
    int wins = 0; foreach (var r in roots) wins += r.wins.Count;
    bool shown = wins > 0 || UiOf(s, roots) > 0;
    if (!t.sys && (verb == "kill" || (verb == "end" && !shown))) End(s, t);
    else foreach (var r in roots) foreach (var h in r.wins) {
      if (Disabled(h)) continue; // tiene un cuadro abierto encima (¿guardar?): eso es contigo
      if (PostMessage(h, WM_CLOSE, IntPtr.Zero, IntPtr.Zero)) t.asked = true;
      else if (Marshal.GetLastWin32Error() == 5) t.denied = true;
    }
    return t;
  }

  static string Close(List<string[]> lines) {
    var s = Take();
    var targets = new List<T>(); var seen = new HashSet<string>(); var order = new List<string>();
    foreach (var l in lines) {
      if (!seen.Add(l[1])) continue;
      order.Add(l[1]);
      var t = Start(s, l[0], l[1], l[2]);
      if (t != null) targets.Add(t);
    }
    var clock = Stopwatch.StartNew();
    for (;;) {
      Thread.Sleep(STEP);
      int now = (int)clock.ElapsedMilliseconds;
      s = Take();
      bool closing = false, settling = false;
      foreach (var t in targets) {
        var alive = Alive(s, t);
        if (alive.Count == 0) continue; // ya no está
        if (t.ended) { if (!t.denied && now < KILL) settling = true; continue; } // se le terminó: un momento para que desaparezca
        int wins = 0; bool asking = true;
        foreach (var p in alive) foreach (var h in p.wins) { wins++; if (!Disabled(h)) asking = false; }
        if (wins > 0 || UiOf(s, alive) > 0) {
          t.quietAt = -1; t.count = -1;
          // Se le espera solo si le queda una ventana a la que se le pidió cerrar: si todas están bloqueadas tras un cuadro, o lo único
          // que muestra es un cuadro, ya está preguntando algo y eso es contigo. Nunca se termina aquí.
          if (!t.denied && wins > 0 && !asking) closing = true;
          continue;
        }
        if (t.sys || !t.asked) continue; // el Explorador sin carpetas abiertas así se queda; y a lo que no se le pidió nada no hay qué esperarle
        int count = Tree(s, alive).Count;
        if (t.quietAt < 0 || (t.count >= 0 && count < t.count)) t.quietAt = now; // acaba de cerrar su ventana, o sigue saliendo
        t.count = count;
        if (now - t.quietAt < GRACE) settling = true; // un momento para que termine de salir solo. Tampoco se termina.
      }
      if (!settling && (!closing || now >= WAIT)) break;
      if (now >= WAIT + GRACE + 2000) break;
    }
    Thread.Sleep(400);
    s = Take();
    var state = new Dictionary<string, string>();
    foreach (var t in targets) {
      var alive = Alive(s, t);
      string st, ids = "";
      if (alive.Count == 0) {
        st = "closed";
        // «volvió»: se le terminó y ya hay otro proceso de ese programa, nacido después (se reabre solo)
        G g; if (t.ended && s.groups.TryGetValue(t.key, out g)) foreach (var r in g.roots) if (r.create > t.endedOn) { st = "back"; break; }
      } else if (t.denied) st = "denied";
      else {
        int wins = 0; foreach (var p in alive) wins += p.wins.Count;
        // open = sigue con algo a la vista (o se le terminó y no se va) · hidden = cerró su ventana pero sigue vivo: se escondió junto
        // al reloj o aún está guardando (no se le terminó) · lo de Windows sin ventanas se da por cerrado
        st = t.ended || wins > 0 || UiOf(s, alive) > 0 ? "open" : t.sys ? "closed" : "hidden";
      }
      if (st == "open" || st == "hidden") foreach (var p in alive) ids += (ids == "" ? "" : ",") + p.pid + ":" + p.create;
      state[t.key] = "\"st\":\"" + st + "\"" + (ids == "" ? "" : ",\"ids\":\"" + ids + "\"");
    }
    var sb = new StringBuilder("{\"closed\":[");
    bool first = true;
    foreach (var key in order) {
      string st; if (!state.TryGetValue(key, out st)) st = "\"st\":\"closed\""; // no estaba al empezar
      if (!first) sb.Append(',');
      first = false;
      sb.Append("{\"k\":\"").Append(Esc(key)).Append("\",").Append(st).Append('}');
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
      else if (args[0] == "close") {
        var lines = new List<string[]>();
        var input = new System.IO.StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
        string line;
        while ((line = input.ReadLine()) != null) {
          var f = line.Split('\t');
          if (f.Length < 2 || (f[0] != "ask" && f[0] != "end" && f[0] != "kill")) continue; // lo que no se entiende no se toca
          string key = f[1].Trim().ToLowerInvariant();
          if (key != "") lines.Add(new[] { f[0], key, f.Length > 2 ? f[2].Trim() : "" });
        }
        output.Write(Close(lines) + "\n");
      } else return 2;
      output.Flush();
      return 0;
    } catch (Exception e) {
      try { output.Write("{\"error\":\"" + Esc(e.GetType().Name) + "\"}\n"); output.Flush(); } catch { }
      return 1;
    }
  }
}
