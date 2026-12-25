export default function Error({ error }) {
  if (!error) return null;

  return error.body?.errors ? (
    <ul>
      {error.body.errors.map(({ field, message, reason }, idx) => (
        <li key={idx}>
          {field && `${field}: `}
          {message ?? reason}
        </li>
      ))}
    </ul>
  ) : (
    <span>{error.message}</span>
  );
}
