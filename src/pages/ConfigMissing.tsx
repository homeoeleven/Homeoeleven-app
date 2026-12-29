export default function ConfigMissing() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="max-w-lg space-y-3">
        <img src="/logo.png" alt="HOMEO ELEVEN" className="mb-4 h-12 w-auto" />
        <h1 className="text-2xl font-bold">Supabase is not connected</h1>
        <p className="text-ink-soft">Copy <code>.env.example</code> to <code>.env.local</code>, add your project URL and anon key, then restart the dev server. On Netlify, add the same two variables under Site configuration → Environment variables and redeploy.</p>
      </div>
    </div>
  )
}
