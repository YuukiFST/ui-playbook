// The same interface written right, plus code that looks similar and is fine; no lint rule may fire here.
export const viewport = { width: 'device-width', maximumScale: 5 };
export const Shell = () => <main className="flex h-dvh max-h-[80dvh] w-screen">Hi</main>;
export const Card = () => <div className="rounded-lg transition-colors hover:transition-[opacity,transform]">Hi</div>;
export const Pop = () => <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ scale: 1 }} className="scale-95" />;
export const Swap = () => <AnimatePresence mode="popLayout"><Panel /></AnimatePresence>;
export const Search = () => <input placeholder="Search…" data-range="1...9" />;
export const Save = ({ saving }) => <Button loading={saving}>Save</Button>;
export const Icon = ({ saving }) => <Button>{saving ? <Spinner /> : <SaveIcon />}Save</Button>;
export const Over = ({ saving }) => <Button>{saving && <Spinner className="absolute inset-0 m-auto" />}<span>Save</span></Button>;
export const Confirm = () => <AlertDialogTitle>Delete the key “Production”?</AlertDialogTitle>;
export const Empty = () => <p>No invoices yet</p>;
export const Bar = ({ value, unit }) => <span>{value === null ? 'no data' : value} {unit}</span>;
export const Help = () => <a href="/dns">Troubleshoot domain verification</a>;
export const merge = (a, b) => [...a, ...b, 'raw ... log'];
