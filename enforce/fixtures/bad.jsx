// One or more violations of every lint rule; scripts/check-enforce.mjs expects each rule to fire here.
export const viewport = { maximumScale: 1 };
export const Shell = () => <main className="flex h-screen">Hi</main>;
export const Card = () => <div className="rounded-lg transition-all">Hi</div>;
export const Pop = () => <motion.div initial={{ opacity: 0, scale: 0 }} className="dark:scale-0" />;
export const Swap = () => <AnimatePresence mode="wait"><Panel /></AnimatePresence>;
export const Search = () => <input placeholder="Search…" aria-label="Find..." />;
export const Save = ({ saving }) => <Button>{saving ? <Spinner /> : 'Save'}</Button>;
export const Send = ({ sending }) => <Button>{sending && <Loader2 />}Send</Button>;
export const Confirm = () => <AlertDialogTitle>Are you sure?</AlertDialogTitle>;
export const Empty = () => <p>Nenhum registro encontrado</p>;
export const EmptyList = ({ rows }) => <p>{rows.length === 0 ? 'No data' : rows.length}</p>;
export const Help = () => <a href="/dns">Learn more</a>;
