using Microsoft.AspNet.SignalR;
using System.Threading.Tasks;

namespace SurpriseBox.Hubs
{
    // Stateless SignalR Hub for live 12-box progress & unlock broadcasting (zero DB writes)
    public class SurpriseBoxHub : Hub
    {
        // Add connected client to a specific boxCode group
        public async Task JoinBoxGroup(string boxCode)
        {
            if (!string.IsNullOrWhiteSpace(boxCode))
            {
                await Groups.Add(Context.ConnectionId, boxCode);
            }
        }

        // Broadcast updated X/12 count to all participants in the boxCode group
        public void BroadcastBoxProgress(string boxCode, int count)
        {
            if (!string.IsNullOrWhiteSpace(boxCode))
            {
                Clients.Group(boxCode).boxProgressUpdated(boxCode, count);
            }
        }

        // Broadcast 12/12 unlock event to all participants simultaneously
        public void BroadcastBoxUnlocked(string boxCode)
        {
            if (!string.IsNullOrWhiteSpace(boxCode))
            {
                Clients.Group(boxCode).boxUnlocked(boxCode);
            }
        }
    }
}
