import { AlertCircle, RotateCw } from "lucide-react";

export function ErrorNotice({
  message,
  onRetry,
  title = "We couldn't complete that request",
}: {
  message: string;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <div className="error-notice" role="alert">
      <AlertCircle size={19} aria-hidden="true" />
      <div className="error-notice-copy">
        <strong>{title}</strong>
        <p>{message}</p>
      </div>
      {onRetry && (
        <button className="secondary-button error-retry" onClick={onRetry}>
          <RotateCw size={15} />
          Try again
        </button>
      )}
    </div>
  );
}
