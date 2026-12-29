import { useContext, useState } from "react";
import { ConnectionContext } from "@contexts";
import { useStatus } from "@hooks/useQueries";
import { isUnauthenticatedError } from "@lib/errors";
import { cross } from "@lib/icons";
import IconButton from "./IconButton";
import Surface from "./Surface";
import s from "./ConnectionNotice.module.css";

export default function ConnectionNotice() {
  const statusQuery = useStatus();
  const connection = useContext(ConnectionContext);
  const [isDismissed, setIsDismissed] = useState(false);

  const hasStatusError =
    statusQuery.isError && !isUnauthenticatedError(statusQuery.error);
  const hasSocketError = Boolean(connection?.hasConnectionError);
  const hasError = hasStatusError || hasSocketError;

  if (!hasError && isDismissed) {
    setIsDismissed(false);
  }

  if (!hasError || isDismissed) {
    return null;
  }

  const isRetrying = statusQuery.isFetching;

  return (
    <div className={s.container} role="alert" aria-live="assertive">
      <Surface level={6} className={s.card}>
        <span className={s.indicator} aria-hidden="true" />
        <div className={s.content}>
          <p className={s.title}>Connection lost</p>
          <p className={s.message}>
            {isRetrying
              ? "Checking server connection..."
              : "Unable to reach the server. Reconnecting..."}
          </p>
        </div>
        <div className={s.actions}>
          <button
            type="button"
            className={s.retry}
            onClick={handleRetry}
            disabled={isRetrying}
          >
            {isRetrying ? "Retrying..." : "Retry"}
          </button>
          <IconButton
            src={cross}
            alt="Dismiss notification"
            className={s.dismiss}
            onClick={handleDismiss}
          />
        </div>
      </Surface>
    </div>
  );

  function handleRetry() {
    connection?.reconnect();
    statusQuery.refetch();
  }

  function handleDismiss() {
    setIsDismissed(true);
  }
}
