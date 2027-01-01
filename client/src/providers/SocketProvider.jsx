import { useCallback, useEffect, useMemo, useState } from "react";
import { ConnectionContext } from "@contexts";
import { socket } from "@lib/socket";

export function SocketProvider({ children }) {
  const [hasConnectionError, setHasConnectionError] = useState(
    () => !socket.connected,
  );

  const reconnect = useCallback(() => {
    if (!socket.connected) {
      socket.connect();
    }
  }, []);

  useEffect(() => {
    const onConnect = () => setHasConnectionError(false);
    const onConnectError = () => setHasConnectionError(true);
    const onDisconnect = (reason) => {
      if (reason !== "io client disconnect") {
        setHasConnectionError(true);
      }
    };

    socket.on("connect", onConnect);
    socket.on("connect_error", onConnectError);
    socket.on("disconnect", onDisconnect);

    return () => {
      socket.off("connect", onConnect);
      socket.off("connect_error", onConnectError);
      socket.off("disconnect", onDisconnect);
    };
  }, []);

  const value = useMemo(
    () => ({ hasConnectionError, reconnect }),
    [hasConnectionError, reconnect],
  );

  return (
    <ConnectionContext value={value}>{children}</ConnectionContext>
  );
}
