namespace ToraboHud;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        // Prevent duplicate HUD instances from stacking on top of each other.
        using var mutex = new Mutex(true, "ToraboKeyboardHudSingleInstance", out bool createdNew);
        if (!createdNew) return;

        string? explicitRoot = null;
        for (int i = 0; i < args.Length - 1; i += 1)
        {
            if (args[i] == "--root")
            {
                explicitRoot = args[i + 1];
            }
        }

        ApplicationConfiguration.Initialize();
        Application.Run(new HudForm(explicitRoot));
    }
}
