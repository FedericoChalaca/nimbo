// Íconos de accesos directos y programas tal como los muestra Windows: para un .lnk, el del programa al que apunta (Electron devuelve
// la hoja con flecha de «acceso directo», la misma para todos). Lee rutas por la entrada (una por línea, UTF-8) y por cada una escribe
// una línea: el PNG de 48 px en base64, o vacía si Windows no dio ícono. Solo lee. Lo compila windows.js (ensureExe) con el csc de
// Windows y lo usa startapps.js para el menú de inicio.
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

static class Iconos {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct SHFILEINFO {
    public IntPtr hIcon; public int iIcon; public uint dwAttributes;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szDisplayName;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 80)] public string szTypeName;
  }
  // Solo se usa GetIcon; los demás están para que quede en su puesto de la tabla.
  [ComImport, Guid("46EB5926-582E-4017-9FDF-E8998DAA0950"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IImageList {
    [PreserveSig] int Add(IntPtr a, IntPtr b, ref int c);
    [PreserveSig] int ReplaceIcon(int a, IntPtr b, ref int c);
    [PreserveSig] int SetOverlayImage(int a, int b);
    [PreserveSig] int Replace(int a, IntPtr b, IntPtr c);
    [PreserveSig] int AddMasked(IntPtr a, int b, ref int c);
    [PreserveSig] int Draw(IntPtr a);
    [PreserveSig] int Remove(int a);
    [PreserveSig] int GetIcon(int i, int flags, ref IntPtr icon);
  }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SHGetFileInfo(string path, uint attrs, ref SHFILEINFO info, uint size, uint flags);
  [DllImport("shell32.dll", EntryPoint = "#727")] static extern int SHGetImageList(int list, ref Guid riid, out IImageList ppv);
  [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr h);

  [STAThread]
  static void Main() {
    var output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
    var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
    Guid iid = new Guid("46EB5926-582E-4017-9FDF-E8998DAA0950");
    IImageList list = null;
    try { SHGetImageList(2, ref iid, out list); } catch { } // 2 = la lista de íconos de 48 px
    string line;
    while ((line = input.ReadLine()) != null) {
      string png = "";
      try {
        var info = new SHFILEINFO();
        uint size = (uint)Marshal.SizeOf(info);
        IntPtr h = IntPtr.Zero;
        if (list != null && SHGetFileInfo(line, 0, ref info, size, 0x4000) != IntPtr.Zero) list.GetIcon(info.iIcon, 1, ref h); // su puesto en la lista → el ícono
        if (h == IntPtr.Zero && SHGetFileInfo(line, 0, ref info, size, 0x100) != IntPtr.Zero) h = info.hIcon; // si no, el de 32 px
        if (h != IntPtr.Zero) {
          using (var ico = Icon.FromHandle(h)) using (var bmp = ico.ToBitmap()) using (var ms = new MemoryStream()) { bmp.Save(ms, ImageFormat.Png); png = Convert.ToBase64String(ms.ToArray()); }
          DestroyIcon(h);
        }
      } catch { }
      output.WriteLine(png);
    }
    output.Flush();
  }
}
