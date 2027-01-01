import Home from '../home';
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };
export const metadata = { title: 'Mally Mobile' };
export default function Page() { return <div className="m"><Home mobile /></div>; }
