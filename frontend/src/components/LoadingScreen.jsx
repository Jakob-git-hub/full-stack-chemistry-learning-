export default function LoadingScreen({ message }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex min-h-screen items-center justify-center bg-gray-50 px-4 text-center"
    >
      <div className="flex flex-col items-center gap-3">
        <div
          aria-hidden="true"
          className="w-12 h-12 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"
        />
        <p className="text-gray-500 font-medium">{message}</p>
      </div>
    </div>
  );
}
