// Los widgets del escritorio de Nimbo: mantiene su ventana pegada al fondo (encima de los iconos del escritorio, debajo de tus
// programas) y la vuelve a poner encima del escritorio mientras dure «Mostrar escritorio» (Win+D): ahí Windows sube el escritorio
// por encima de todo lo que no esté «siempre encima», y la ventana del fondo quedaría tapada. Lo compila windows.js (ensureExe) con el csc.exe que trae Windows y lo
// lanza main/desk.js.
// Órdenes por la entrada estándar:  desk <hwnd> [0|1] [0|1]  ·  desk 0 = soltarla
//   el primer 1 = dejarla arriba (estás organizando los widgets); el segundo 1 = «despejar el escritorio»: esconder los iconos de
//   Windows para que solo se vea lo de Nimbo (ver Icons). Vuelven con un 0, y siempre que este programa se va.
//   wall <hwnd> = la ventana del fondo animado: va siempre justo debajo de la de los widgets (o sola, si no hay)  ·  wall 0 = no hay
// A cada orden «desk» responde «ok» por la salida cuando la ventana ya quedó en su sitio (desk.js espera eso para mostrar las fichas).
// Argumento: el id del proceso de Nimbo. Solo toca ventanas de ESE proceso, y si Nimbo deja de existir o cierra la entrada, se cierra.
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class Escritorio {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int cmd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool SetProp(IntPtr h, string name, IntPtr data);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr GetProp(IntPtr h, string name);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr RemoveProp(IntPtr h, string name);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out int value, int size);
  const int GWL_STYLE = -16, WS_VISIBLE = 0x10000000, SW_HIDE = 0, SW_SHOWNA = 8;
  const int GWL_EXSTYLE = -20, WS_EX_TOPMOST = 8, WS_EX_TOOLWINDOW = 0x80, WS_EX_APPWINDOW = 0x40000, WS_EX_NOACTIVATE = 0x8000000;
  const uint FLAGS = 0x0001 | 0x0002 | 0x0010; // sin cambiar tamaño ni lugar, y sin quitarle el foco a nadie
  static readonly IntPtr TOP = IntPtr.Zero, BOTTOM = new IntPtr(1), TOPMOST = new IntPtr(-1), NOTOPMOST = new IntPtr(-2);

  delegate void WinEvent(IntPtr hook, uint ev, IntPtr h, int obj, int child, uint thread, uint time);
  [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr h; public uint m; public IntPtr w, l; public uint t; public int x, y; }
  [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr mod, WinEvent f, uint pid, uint thread, uint flags);
  [DllImport("user32.dll")] static extern int GetMessage(out MSG m, IntPtr h, uint a, uint b);
  [DllImport("user32.dll")] static extern IntPtr DispatchMessage(ref MSG m);
  static readonly AutoResetEvent front = new AutoResetEvent(false); // cambió la ventana del frente
  static WinEvent onFront; // guardado: si el recolector se lo lleva, Windows llamaría a la nada

  static readonly object gate = new object();
  static volatile IntPtr desk = IntPtr.Zero;
  static volatile IntPtr wall = IntPtr.Zero; // la del fondo animado
  static bool keepUp = false;
  static bool fresh = false; // acaba de llegar una orden: recién abierta, la ventana está encima de todo
  static volatile bool lifted = false; // «Mostrar escritorio» está puesto: hay que mirar seguido (que siga encima del escritorio, y bajarla a tiempo)
  static uint parent = 0;

  static string ClassOf(IntPtr h) { var c = new StringBuilder(64); GetClassName(h, c, 64); return c.ToString(); }
  static bool IsDeskClass(string c) { return c == "Progman" || c == "WorkerW"; }
  static bool Cloaked(IntPtr h) { int c; return DwmGetWindowAttribute(h, 14, out c, 4) == 0 && c != 0; }
  // Un programa a la vista: las reglas de Alt+Tab y que no esté minimizado
  static bool IsApp(IntPtr h) {
    if (IsIconic(h) || GetWindow(h, 4) != IntPtr.Zero) return false;
    int ex = GetWindowLong(h, GWL_EXSTYLE);
    if ((ex & (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE)) != 0 && (ex & WS_EX_APPWINDOW) == 0) return false;
    var t = new StringBuilder(4);
    return GetWindowText(h, t, 4) > 0 && !Cloaked(h);
  }

  // Medido en Windows 11 (26300): al fondo (HWND_BOTTOM) una ventana queda justo ENCIMA del escritorio (Progman, que tiene los iconos);
  // con «Mostrar escritorio» Progman sube hasta quedar debajo de las «siempre encima» y lo demás (minimizado o no) queda debajo de él.
  // En Windows 10 el que sube puede ser un WorkerW con los iconos: por eso se busca la ventana que los tiene y no una clase fija.
  // Ahí la ventana se mete justo encima del escritorio, sin volverla «siempre encima». Hasta la primera versión sí se volvía, y eso
  // dejaba «siempre encima» PARA SIEMPRE a otro programa (medido): al quitar «Mostrar escritorio» Windows devuelve cada ventana detrás
  // de la que tenía delante, y una ventana corriente que queda delante de una «siempre encima» pasa a serlo. «Siempre encima» solo
  // mientras se organizan los widgets, y ni así mientras el escritorio esté mostrado.
  static void Tick() {
    if (desk != IntPtr.Zero && !IsWindow(desk)) desk = IntPtr.Zero;
    if (wall != IntPtr.Zero && !IsWindow(wall)) wall = IntPtr.Zero;
    IntPtr d = desk != IntPtr.Zero ? desk : wall, w = wall;
    if (d == IntPtr.Zero) { lifted = false; return; }
    Order(d, w);
    // El fondo, justo debajo de los widgets (también mientras se organizan: así se ve el escritorio y no tus programas)
    if (w != IntPtr.Zero && w != d && GetWindow(d, 2) != w) SetWindowPos(w, d, 0, 0, 0, 0, FLAGS);
  }
  static void Order(IntPtr d, IntPtr w) {
    IntPtr host = IntPtr.Zero, lastTop = IntPtr.Zero, prev = IntPtr.Zero;
    bool seenDesk = false, under = false, raised = false, appUnder = false, topBelow = false;
    EnumWindows((h, l) => { // de arriba hacia abajo
      if (h == w && h != d) return true; // el fondo animado va con los widgets: no cuenta como programa
      if (h == d) { seenDesk = true; if (host != IntPtr.Zero) under = true; return true; } // quedó debajo del escritorio: no se ve
      bool vis = IsWindowVisible(h);
      if (host != IntPtr.Zero) { if (vis && !IsDeskClass(ClassOf(h)) && !Cloaked(h)) { raised = true; return !under && !seenDesk; } return true; } // algo a la vista debajo del escritorio: está levantado
      string c = ClassOf(h);
      bool deskClass = IsDeskClass(c);
      if (deskClass && FindWindowEx(h, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) { host = h; return true; }
      prev = h; // la última ventana antes del escritorio: detrás de ella es «justo encima del escritorio»
      if (deskClass || !vis) return true;
      if ((GetWindowLong(h, GWL_EXSTYLE) & WS_EX_TOPMOST) != 0) { if (!IsIconic(h)) { lastTop = h; if (seenDesk && !Cloaked(h)) topBelow = true; } }
      else if (seenDesk && IsApp(h)) appUnder = true; // un programa quedó debajo de los widgets: hay que volver al fondo
      return true;
    }, IntPtr.Zero);
    bool up = (GetWindowLong(d, GWL_EXSTYLE) & WS_EX_TOPMOST) != 0;
    bool shown = host != IntPtr.Zero && raised; // «Mostrar escritorio» está puesto
    bool ended = lifted && !shown; // se acaba de quitar: Windows devuelve tus ventanas encima de los widgets, pero no todas (las de herramientas quedan debajo)
    lifted = shown;
    if (keepUp && !shown) { // organizando: encima de tus programas, pero debajo de las demás «siempre encima» (Nimbo y su barra quedan arriba)
      if (!up) { SetWindowPos(d, TOPMOST, 0, 0, 0, 0, FLAGS); if (lastTop != IntPtr.Zero) SetWindowPos(d, lastTop, 0, 0, 0, 0, FLAGS); }
      else if (topBelow) SetWindowPos(d, lastTop, 0, 0, 0, 0, FLAGS); // quedó delante de otra «siempre encima» (la que tenía delante se cerró justo entonces)
      return;
    }
    if (up) SetWindowPos(d, NOTOPMOST, 0, 0, 0, 0, FLAGS); // queda encima de todas las ventanas corrientes
    if (host != IntPtr.Zero && under) SetWindowPos(d, prev != IntPtr.Zero ? prev : TOP, 0, 0, 0, 0, FLAGS); // justo encima del escritorio
    else if (appUnder || ended || ((up || fresh) && !shown)) SetWindowPos(d, BOTTOM, 0, 0, 0, 0, FLAGS);
    fresh = false;
  }

  // --- «Despejar el escritorio»: los iconos de Windows escondidos mientras los widgets estén puestos ---
  // Los iconos son una lista (SysListView32) dentro de la ventana del escritorio. Se esconde esa lista: nada se borra ni se mueve, no
  // se cambia ningún ajuste de Windows, y cada icono sigue en su sitio para cuando vuelva. Vuelve con la orden contraria, cuando este
  // programa se va (Nimbo se cerró, aunque sea de golpe: desk.js lo lanza suelto para que alcance) y sola si se reinicia el Explorador.
  // La marca queda en la propia lista: así solo se devuelve lo que escondió Nimbo —no lo que escondiste tú en Windows (clic derecho →
  // Ver → Mostrar iconos del escritorio) ni otro programa— aunque este programa se haya caído entre tanto y sea otro el que la devuelve.
  // ponytail: si a este programa lo matan a la fuerza y Nimbo no vuelve a abrirse, la lista queda escondida hasta reiniciar el
  // Explorador (o hasta quitar y poner «Mostrar iconos del escritorio» en Windows). Si pasa: que la devuelva también ventanas.cs.
  const string MARK = "NimboDespejado";
  static bool bare = false;
  static IntPtr iconList = IntPtr.Zero;
  static IntPtr IconList() {
    if (iconList != IntPtr.Zero && IsWindow(iconList) && ClassOf(iconList) == "SysListView32") return iconList;
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      if (!IsDeskClass(ClassOf(h))) return true;
      IntPtr view = FindWindowEx(h, IntPtr.Zero, "SHELLDLL_DefView", null);
      if (view != IntPtr.Zero) found = FindWindowEx(view, IntPtr.Zero, "SysListView32", null);
      return found == IntPtr.Zero;
    }, IntPtr.Zero);
    return iconList = found;
  }
  static bool HiddenInWindows() {
    try {
      using (var k = Microsoft.Win32.Registry.CurrentUser.OpenSubKey("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced")) {
        object v = k == null ? null : k.GetValue("HideIcons");
        return v is int && (int)v == 1;
      }
    } catch { return false; }
  }
  // Sin esperar a que el Explorador responda (ShowWindowAsync): si está ocupado, este programa no se queda colgado con él
  static void Icons() {
    IntPtr list = IconList();
    if (list == IntPtr.Zero) return;
    bool vis = (GetWindowLong(list, GWL_STYLE) & WS_VISIBLE) != 0;
    if (bare) { if (vis) { SetProp(list, MARK, new IntPtr(1)); ShowWindowAsync(list, SW_HIDE); } return; }
    if (GetProp(list, MARK) == IntPtr.Zero) return; // no los escondió Nimbo: no se tocan
    RemoveProp(list, MARK);
    if (!vis && !HiddenInWindows()) ShowWindowAsync(list, SW_SHOWNA);
  }
  /** Irse: antes, los iconos de Windows vuelven. */
  static void Leave() { lock (gate) { bare = false; try { Icons(); } catch { } } Environment.Exit(0); }

  static void Main(string[] args) {
    uint.TryParse(args.Length > 0 ? args[0] : "", out parent);
    AppDomain.CurrentDomain.UnhandledException += (s, e) => { bare = false; try { Icons(); } catch { } }; // pase lo que pase, no quedan escondidos
    var reader = new Thread(() => {
      string line;
      var input = new System.IO.StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
      var output = Console.OpenStandardOutput();
      var ok = Encoding.ASCII.GetBytes("ok\n");
      while ((line = input.ReadLine()) != null) {
        var p = line.Trim().Split(' ');
        long v;
        if (p.Length < 2 || (p[0] != "desk" && p[0] != "wall") || !long.TryParse(p[1], out v)) continue;
        var h = new IntPtr(v);
        uint pid = 0;
        if (v != 0) { GetWindowThreadProcessId(h, out pid); if (!IsWindow(h) || pid != parent) continue; } // solo ventanas de Nimbo
        if (p[0] == "wall") { lock (gate) { wall = h; } continue; } // la acomoda la orden «desk» que viene detrás
        lock (gate) { desk = h; keepUp = p.Length > 2 && p[2] == "1"; bare = (v != 0 || wall != IntPtr.Zero) && p.Length > 3 && p[3] == "1"; fresh = true; try { Tick(); } catch { } try { Icons(); } catch { } }
        try { output.Write(ok, 0, ok.Length); output.Flush(); } catch { }
      }
      Leave(); // Nimbo cerró la entrada
    }) { IsBackground = true };
    reader.Start();
    // Recorrer todas las ventanas 4 veces por segundo costaba 0,5 % de un núcleo (medido). El orden solo se revisa cuando puede haber
    // cambiado: al cambiar la ventana que está al frente o las dos vecinas de la de los widgets (con el escritorio ya al frente,
    // «Mostrar escritorio» no cambia la primera pero sí las segundas) y un segundo más, mientras el escritorio siga mostrado, y por
    // si acaso cada 2 s. Preguntar esas tres cosas no cuesta nada.
    // Con «Mostrar escritorio» el fondo de Windows se asomaría ese cuarto de segundo: Windows avisa cuando cambia la ventana del frente
    // (SetWinEventHook) y ahí se mira seguido un momento.
    var hook = new Thread(() => {
      onFront = (a, b, c, i, j, t, u) => front.Set();
      if (SetWinEventHook(3, 3, IntPtr.Zero, onFront, 0, 0, 0) == IntPtr.Zero) return;
      MSG m; while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) DispatchMessage(ref m);
    }) { IsBackground = true };
    hook.Start();
    IntPtr lastFg = IntPtr.Zero, lastBelow = IntPtr.Zero, lastAbove = IntPtr.Zero;
    int burst = 0;
    for (int n = 0; ; n++) {
      if (parent != 0 && n % 8 == 0) { try { Process.GetProcessById((int)parent); } catch { Leave(); } }
      IntPtr high = desk != IntPtr.Zero ? desk : wall, low = wall != IntPtr.Zero ? wall : desk, fg = GetForegroundWindow();
      IntPtr below = low == IntPtr.Zero ? IntPtr.Zero : GetWindow(low, 2), above = high == IntPtr.Zero ? IntPtr.Zero : GetWindow(high, 3);
      if (fg != lastFg || below != lastBelow || above != lastAbove) { lastFg = fg; lastBelow = below; lastAbove = above; burst = 12; }
      // (y de paso, despejado: si el Explorador se reinició o volvió a mostrar sus iconos, se esconden otra vez)
      if (burst > 0 || lifted || n % 8 == 0) { if (burst > 0) burst--; lock (gate) { try { Tick(); } catch { } if (bare) { try { Icons(); } catch { } } } }
      if (front.WaitOne(burst > 4 ? 40 : 250)) burst = 12;
    }
  }
}
