import React, { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, Lock, Printer } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { api } from '../lib/api';
import { PortfolioData } from '../types/hirehive';
import { PortfolioRenderedCard } from './PortfolioBuilderView';

export const PublicPortfolioView: React.FC = () => {
  const { publicSlug, portfolio, navigate } = useAppState();
  const [serverPortfolio, setServerPortfolio] = useState<PortfolioData | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(publicSlug));

  useEffect(() => {
    let active = true;
    if (!publicSlug) {
      setLoading(false);
      return;
    }

    setLoading(true);
    api.portfolio
      .getPublicPortfolio(publicSlug)
      .then((res) => {
        if (active) setServerPortfolio(res.portfolio);
      })
      .catch(() => {
        if (active) setServerPortfolio(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [publicSlug]);

  const localFallbackMatch = portfolio.published && (!publicSlug || portfolio.slug === publicSlug) ? portfolio : null;
  const activePortfolio = serverPortfolio || localFallbackMatch;

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0E1318] py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="no-print flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('portfolio-builder')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5DFD5] dark:border-slate-700 bg-white dark:bg-[#151C24] text-xs font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Portfolio Builder</span>
          </button>
          {activePortfolio && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C2410C] text-white text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-12 text-center space-y-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#C2410C] mx-auto" />
            <p className="text-xs text-slate-500 dark:text-slate-400">Loading published portfolio…</p>
          </div>
        ) : activePortfolio ? (
          <>
            <PortfolioRenderedCard portfolio={activePortfolio} />
            <footer className="no-print text-center text-xs text-slate-500 dark:text-slate-400">
              Published via HireHive Portfolio Builder · Only owner-approved fields are displayed.
            </footer>
          </>
        ) : (
          <div className="rounded-2xl border border-[#E5DFD5] dark:border-slate-800 bg-white dark:bg-[#151C24] p-10 text-center space-y-3">
            <Lock className="w-8 h-8 text-slate-400 mx-auto" />
            <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              Portfolio Draft is Private
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              This portfolio has not been published yet or was unpublished by its owner.
            </p>
            <button
              type="button"
              onClick={() => navigate('portfolio-builder')}
              className="px-4 py-2 rounded-xl bg-[#C2410C] text-white text-xs font-semibold"
            >
              Return to Editor
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
