package pe.edu.doramayer.portal;

/** Outbound integration. Returns only after the channel accepts the reply. */
public interface PortalChatDelivery {
    void send(String channel, String recipientId, String body);
}
