using Microsoft.Owin;
using Owin;

[assembly: OwinStartup(typeof(SurpriseBox.Startup))]

namespace SurpriseBox
{
    // OWIN Startup class to map SignalR endpoints
    public class Startup
    {
        public void Configuration(IAppBuilder app)
        {
            // Enable SignalR hub routing (/signalr)
            app.MapSignalR();
        }
    }
}
