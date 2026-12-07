import { useEffect, useState } from 'react';
import { Layers, Search, Info } from 'lucide-react';
import { api } from '../services/api.js';
import { DOMAIN_OPTIONS, formatInr } from '../utils/formatters.js';

export default function CataloguePage() {
  const [items, setItems] = useState([]);
  const [domain, setDomain] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getCatalogue(domain === 'All' ? {} : { domain })
      .then((res) => setItems(res.data || []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [domain]);

  const filtered = items.filter((item) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6">
        <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
          <Layers className="h-5 w-5" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            Configurable Reference Catalogue
          </span>
        </div>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Approximate INR Component Price Catalogue
        </h1>
        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
          Baseline Indian student/maker component prices used by the backend to anchor Gemini
          AI estimates and prevent hallucinated pricing.
        </p>
      </div>

      <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Catalogue values are configurable approximate reference prices in INR (editable in{' '}
          <code>backend/src/data/componentCatalogue.js</code>), not live e-commerce quotes.
        </span>
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter components by name or category..."
            className="w-full rounded-xl border border-zinc-200 bg-white py-2 pr-3 pl-9 text-sm dark:border-zinc-800 dark:bg-zinc-900"
          />
        </div>
        <select
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <option value="All">All Domains</option>
          {DOMAIN_OPTIONS.filter((d) => d !== 'Other').map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/60">
              <tr>
                <th className="px-5 py-3">Component Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Domains</th>
                <th className="px-5 py-3 text-right">Approx. Unit Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-zinc-500">
                    Loading catalogue...
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30">
                    <td className="px-5 py-3 font-medium text-zinc-900 dark:text-zinc-100">
                      {item.name}
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400">
                      {item.category}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {item.domains.map((d) => (
                          <span
                            key={d}
                            className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                          >
                            {d}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                      ~{formatInr(item.unitPriceInr)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
