import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import toast, { Toaster } from 'react-hot-toast';
import { Menu, X } from 'lucide-react';
import { formatChange, useLivePrices, type LiveQuote } from '../lib/prices';

const links = [
  { name: 'About', href: '#about' },
  { name: 'Platform', href: '#platform' },
  { name: 'Philosophy', href: '#philosophy' },
  { name: 'Questions', href: '#questions' },
];

const features = [
  ['01', 'Investment opportunities', 'Explore available investment opportunities through an organized digital environment. Review the relevant information, understand the associated terms, and engage with the opportunities offered on the account.'],
  ['02', 'Portfolio intelligence', 'Maintain a clearer view of your investments through consolidated portfolio information and investment activity. Understand how the portfolio is structured and monitor relevant changes from the dashboard.'],
  ['03', 'Financial dashboard', 'Your financial position deserves a clear perspective. Account information, portfolio summaries, and financial activity sit in one place.'],
  ['04', 'Transaction management', 'Review transaction history, monitor processing status, and read the record of each funding request, withdrawal, and investment.'],
  ['05', 'Account operations', 'Funding and withdrawals run through the account. Cryptocurrency is the funding method. A request stays pending until it is reviewed.'],
  ['06', 'A connected experience', 'The same account holds the balance, the opportunities, the activity, and the messages to the desk. The tools are there to make that record easier to follow.'],
];

const reasons = [
  ['A unified environment', 'Supported investment and account services are reached through one signed-in account.'],
  ['Greater visibility', 'Portfolio and financial activity are shown as structured account information, not as a performance promise.'],
  ['A considered experience', 'Investment information is presented so the terms can be read before a decision is confirmed.'],
  ['Technology-led access', 'The account is digital: funding instructions, status, and history are available without a separate system.'],
  ['A long-term perspective', 'The emphasis is on informed decisions and the terms shown at the time of an investment, not on a claimed result.'],
  ['Clarity and transparency', 'Processes, statuses, and terms attached to account activity are available to review.'],
];

const questions = [
  ['What is Nexus Edge?', 'Nexus Edge is a digital investment platform that brings investment opportunities, portfolio information, and supported account services into one environment. Funding is in cryptocurrency, and a balance changes only after a request is confirmed.'],
  ['How do I get started?', 'Create an account, confirm the email sent to you, complete any verification the account asks for, and then review the services available to you.'],
  ['Can I monitor my investments?', 'The dashboard shows portfolio and investment activity for the features and records on your account.'],
  ['Are investment returns guaranteed?', 'No. Investment values and outcomes may fluctuate, and you may receive less than the capital you committed. Read the terms and the risk disclosure before you confirm an investment.'],
  ['How do I fund my account?', 'Open Funding in the account, choose a supported cryptocurrency and network, and send the amount shown. The request remains pending until it is confirmed. Processing conditions are shown before you submit.'],
  ['How do withdrawals work?', 'A withdrawal is requested from the account. A 10% fee is taken from the requested amount, and the remainder is what is sent after review. The full request is held until it is approved or returned.'],
  ['How can I contact Nexus Edge?', 'Write through the form on this page, or email info@NexusEdgeFinance.com.'],
  ['Is Nexus Edge suitable for new investors?', 'The account is designed to be understandable. You should still read the investment information, the risks, and the terms before participating.'],
];

function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-nexus-line bg-[#f2f3f5]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <img src="/logo.svg" alt="" className="h-8 w-8" />
          <span className="font-display text-lg">Nexus Edge</span>
        </Link>
        <nav className="hidden items-center gap-7 text-sm md:flex">
          {links.map((link) => (
            <a key={link.href} href={link.href} className="text-nexus-blue transition-colors hover:text-nexus-ink">{link.name}</a>
          ))}
          <Link to="/login" className="btn btn-secondary !px-3 !py-2">Sign in</Link>
        </nav>
        <button
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          className="grid h-11 w-11 place-items-center rounded-lg md:hidden"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <nav className="flex flex-col gap-1 border-t border-nexus-line px-3 py-3 text-sm md:hidden">
          {links.map((link) => (
            <a key={link.href} href={link.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 hover:bg-white">{link.name}</a>
          ))}
          <Link to="/login" onClick={() => setOpen(false)} className="rounded-lg px-3 py-3">Sign in</Link>
          <Link to="/register" onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 text-nexus-gold-dark">Create account</Link>
        </nav>
      )}
    </header>
  );
}

function tapePrice(quote: LiveQuote) {
  const digits = quote.symbol === 'JPY' ? 6 : quote.symbol === 'GBP' ? 4 : 2;
  return `$${quote.price.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

function PriceBanner() {
  const { quotes } = useLivePrices();
  const rows = useMemo(() => quotes.filter((quote) => quote.price > 0), [quotes]);
  const previous = useRef<Record<string, number>>({});
  const [moved, setMoved] = useState<Record<string, 'up' | 'down'>>({});

  useEffect(() => {
    const next: Record<string, 'up' | 'down'> = {};
    for (const quote of rows) {
      const before = previous.current[quote.symbol];
      if (before && before !== quote.price) next[quote.symbol] = quote.price > before ? 'up' : 'down';
      previous.current[quote.symbol] = quote.price;
    }
    if (!Object.keys(next).length) return;
    setMoved(next);
    const timer = window.setTimeout(() => setMoved({}), 900);
    return () => window.clearTimeout(timer);
  }, [rows]);

  return (
    <div className="price-tape overflow-hidden border-b border-nexus-line bg-white" aria-label="Live spot quotes">
      <div className="flex items-stretch">
        <p className="tape-label flex shrink-0 items-center border-r border-nexus-line px-4 text-[0.68rem] font-medium uppercase tracking-[0.16em] text-nexus-muted">
          Live spot
        </p>
        {rows.length === 0 ? (
          <p className="px-4 py-2.5 text-sm text-nexus-muted">Waiting for quotes</p>
        ) : (
          <div className="min-w-0 flex-1 snap-x overflow-x-auto md:snap-none md:overflow-hidden">
            <div className="flex w-max md:animate-marquee">
              {[0, 1, 2].map((copy) => (
                <ul key={copy} aria-hidden={copy > 0 || undefined} className={`flex ${copy > 0 ? 'hidden md:flex' : ''}`}>
                  {rows.map((quote) => (
                    <li key={`${copy}-${quote.symbol}`} className={`flex shrink-0 snap-start items-baseline gap-2 px-4 py-2.5 text-sm sm:px-5 ${moved[quote.symbol] === 'up' ? 'tape-up' : moved[quote.symbol] === 'down' ? 'tape-down' : ''}`}>
                      <span className="font-medium">{quote.name}</span>
                      <span className="num">{tapePrice(quote)}</span>
                      <span className={`num text-xs ${quote.change > 0 ? 'text-nexus-success' : quote.change < 0 ? 'text-nexus-danger' : 'text-nexus-muted'}`}>
                        {formatChange(quote.change)}
                      </span>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Contact() {
  return (
    <section id="contact" className="border-t border-nexus-line">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[0.9fr_1.1fr] md:py-20">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-nexus-gold-dark">Support</p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl">Contact Nexus Edge</h2>
          <p className="mt-3 max-w-md text-sm leading-7 text-nexus-blue">
            Questions about an account, a funding request, or a withdrawal go to the same people who review the ledger.
          </p>
          <p className="mt-8 text-sm">
            <span className="block text-xs uppercase tracking-[0.12em] text-nexus-muted">Email</span>
            <a className="mt-1 inline-block underline decoration-nexus-line underline-offset-4 hover:text-nexus-gold-dark" href="mailto:info@NexusEdgeFinance.com">info@NexusEdgeFinance.com</a>
          </p>
        </div>
        <form
          className="panel space-y-3 p-5 sm:p-6"
          onSubmit={async (event) => {
            event.preventDefault();
            const data = Object.fromEntries(new FormData(event.currentTarget).entries());
            try {
              await axios.post('/api/public/contact', data);
              toast.success('Message received.');
              event.currentTarget.reset();
            } catch {
              toast.error('We could not complete your request. Please try again.');
            }
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">First name
              <input name="firstName" required className="field mt-1" />
            </label>
            <label className="text-sm">Last name
              <input name="lastName" required className="field mt-1" />
            </label>
          </div>
          <label className="block text-sm">Email
            <input type="email" name="email" required className="field mt-1" />
          </label>
          <label className="block text-sm">Subject
            <select name="interest" required className="field mt-1">
              <option value="Crypto Portfolio Management">An existing account</option>
              <option value="Fiat Asset Strategies">Funding or a withdrawal</option>
              <option value="Wealth Structuring">Opening an account</option>
              <option value="Other">Something else</option>
            </select>
          </label>
          <label className="block text-sm">Message
            <textarea name="message" required rows={5} className="field mt-1" />
          </label>
          <button type="submit" className="btn btn-primary">Send message</button>
        </form>
      </div>
    </section>
  );
}

export default function Landing() {
  return (
    <div className="min-h-screen bg-nexus-dark text-nexus-ink">
      <Toaster position="top-right" />
      <div className="ink-surface px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-center text-xs leading-5">
        <p className="text-pretty">
          An elevated approach to investment management.{' '}
          <a href="#about" className="whitespace-nowrap underline underline-offset-4">Discover Nexus Edge.</a>
        </p>
      </div>
      <Navbar />
      <PriceBanner />
      <main>
        <section className="px-4 py-8 sm:px-6">
          <div className="relative mx-auto min-h-[30rem] max-w-6xl overflow-hidden rounded-xl sm:min-h-[36rem]">
            <img src="/photos/trading-desk.jpg" alt="A trading desk with candlestick charts across three screens" className="frame-photo" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#101c30] via-[#101c30]/75 to-[#101c30]/25" />
            <div className="on-photo relative z-[1] flex min-h-[30rem] flex-col justify-end gap-8 p-5 sm:min-h-[36rem] sm:gap-10 sm:p-10 lg:flex-row lg:items-end">
              <div className="max-w-xl">
                <p className="photo-kicker text-xs font-medium uppercase tracking-[0.12em] sm:tracking-[0.18em]">A more intelligent approach to investing</p>
                <h1 className="mt-4 font-display text-4xl leading-[1.12] sm:text-6xl">Capital deserves a greater perspective.</h1>
                <p className="photo-muted mt-5 max-w-xl text-[0.98rem] leading-7">
                  Discover a more considered approach to investing. Nexus Edge brings investment opportunities, portfolio visibility, and financial intelligence together in one environment.
                </p>
                <p className="photo-muted mt-4 max-w-xl text-sm leading-7">
                  Funding is in cryptocurrency, and a balance changes only after the request is confirmed.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <a href="#opportunities" className="btn btn-on-photo w-full sm:w-auto">Explore investment opportunities</a>
                  <a href="#about" className="btn btn-secondary w-full sm:w-auto">Discover Nexus Edge</a>
                </div>
              </div>
              <div className="hidden max-w-sm border-t photo-line pt-6 lg:block lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                <p className="font-display text-2xl leading-snug">Capital. Connected to opportunity.</p>
                <p className="photo-muted mt-4 text-sm leading-7">Capital is important. Perspective is essential. Opportunity requires informed decisions.</p>
                <dl className="mt-5 space-y-4 text-sm">
                  <div>
                    <dt className="font-medium">Clarity over complexity</dt>
                    <dd className="photo-muted mt-1 leading-6">Information is presented so a decision can be read before it is confirmed.</dd>
                  </div>
                  <div>
                    <dt className="font-medium">Perspective over speculation</dt>
                    <dd className="photo-muted mt-1 leading-6">The live quotes above are market data. They are not an account balance and not a promised result.</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        <section className="px-4 pb-8 sm:px-6">
          <div className="relative mx-auto min-h-[22rem] max-w-6xl overflow-hidden rounded-xl sm:min-h-[28rem]">
            <img src="/photos/crypto-desk.jpg" alt="Metal tokens and a hardware wallet in front of a trading chart" className="frame-photo" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#101c30]/92 via-[#101c30]/72 to-[#101c30]/25 sm:bg-gradient-to-r" />
            <div className="on-photo relative z-[1] flex min-h-[22rem] max-w-xl flex-col justify-end p-5 sm:min-h-[28rem] sm:p-10">
              <h2 className="font-display text-3xl sm:text-4xl">Investment is more than an allocation of capital.</h2>
              <div className="photo-muted mt-4 space-y-4 text-sm leading-7">
                <p>It is a decision about opportunity, timing, perspective, and the future.</p>
                <p>Nexus Edge brings these considerations into a connected account: discover an opportunity, understand the position of the portfolio, and follow financial activity without leaving the record.</p>
                <p>From the terms on an opportunity to the status of a funding request, the experience is built around what the account can actually show.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="about" className="border-t border-nexus-line">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[0.9fr_1.1fr] md:py-20">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-nexus-gold-dark">About</p>
              <h2 className="mt-3 font-display text-3xl sm:text-4xl">Beyond the conventional approach to investing.</h2>
            </div>
            <div className="space-y-4 text-sm leading-7 text-nexus-blue">
              <p>Nexus Edge was conceived around a simple conviction: investment deserves more than access. It deserves perspective, informed decision-making, and an environment built to support a clearer relationship with capital.</p>
              <p>The platform brings opportunity discovery, portfolio visibility, and account management into one digital experience. A sophisticated experience is defined by the quality of the information and the clarity of the process, not by complexity.</p>
              <p className="font-medium text-nexus-ink">Our purpose is to make investment engagement more intuitive, informed, and accessible through technology.</p>
              <p>Our commitment is to keep improving how an account shows opportunities, financial information, and the status of activity.</p>
            </div>
          </div>
        </section>

        <section id="platform" className="border-t border-nexus-line bg-white">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-20">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-nexus-gold-dark">Platform</p>
            <h2 className="mt-3 max-w-2xl font-display text-3xl sm:text-4xl">Everything connected. Everything within perspective.</h2>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-nexus-blue">
              Discover opportunities. Understand the portfolio. Monitor financial activity. The account is one record.
            </p>
            <ol className="mt-10 divide-y divide-nexus-line border-y border-nexus-line">
              {features.map(([step, title, copy]) => (
                <li key={step} className="grid gap-2 py-5 sm:grid-cols-[4.5rem_14rem_1fr] sm:gap-6">
                  <span className="num text-sm text-nexus-gold-dark">{step}</span>
                  <span className="font-medium">{title}</span>
                  <span className="text-sm leading-7 text-nexus-blue">{copy}</span>
                </li>
              ))}
            </ol>
            <a href="#membership" className="btn btn-secondary mt-8">Explore the platform</a>
          </div>
        </section>

        <section id="philosophy" className="border-t border-nexus-line">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-20">
            <div className="relative min-h-[20rem] overflow-hidden rounded-xl sm:min-h-[24rem]">
              <img src="/photos/chart-screen.jpg" alt="A monitor showing a candlestick trading chart" className="frame-photo" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#101c30] via-[#101c30]/75 to-[#101c30]/20" />
              <div className="on-photo relative z-[1] flex min-h-[20rem] max-w-2xl flex-col justify-end p-5 sm:min-h-[24rem] sm:p-10">
                <h2 className="font-display text-3xl sm:text-4xl">Invest with intention. Think beyond the immediate.</h2>
                <div className="photo-muted mt-4 space-y-4 text-sm leading-7">
                  <p>Markets evolve. Opportunities change. Financial objectives differ. What remains useful is the ability to approach an investment with the information in front of you and a clear view of the account.</p>
                  <p>Nexus Edge does not add complexity for its own sake. Information, process, and status should be readable, and a decision should rest on the terms and risks of the opportunity itself.</p>
                </div>
              </div>
            </div>
            <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-nexus-line bg-nexus-line sm:grid-cols-3">
              {[
                ['Clarity over complexity', 'Accessible information, presented so it can be understood.'],
                ['Perspective over speculation', 'A long view of the opportunity, not a claimed outcome.'],
                ['Technology with purpose', 'The account should make participation and visibility simpler.'],
              ].map(([title, copy]) => (
                <div key={title} className="bg-nexus-dark p-5">
                  <p className="font-medium">{title}</p>
                  <p className="mt-2 text-sm leading-6 text-nexus-blue">{copy}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="why" className="border-t border-nexus-line bg-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[0.8fr_1.2fr] md:py-20">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl">A different standard of investment experience.</h2>
              <p className="mt-4 text-sm leading-7 text-nexus-blue">The distinction is in how the account brings the record together, with the investor at the centre.</p>
            </div>
            <dl className="divide-y divide-nexus-line border-y border-nexus-line">
              {reasons.map(([title, copy]) => (
                <div key={title} className="grid gap-1 py-4 sm:grid-cols-[13rem_1fr] sm:gap-6">
                  <dt className="text-sm font-medium">{title}</dt>
                  <dd className="text-sm leading-6 text-nexus-blue">{copy}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="opportunities" className="border-t border-nexus-line">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-20">
            <div className="relative min-h-[20rem] overflow-hidden rounded-xl sm:min-h-[22rem]">
              <img src="/photos/wallet.jpg" alt="A hardware wallet and metal tokens beside a laptop showing a trading chart" className="frame-photo" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#101c30]/92 via-[#101c30]/72 to-[#101c30]/15" />
              <div className="on-photo relative z-[1] flex min-h-[20rem] max-w-xl flex-col justify-end p-5 sm:min-h-[22rem] sm:p-10">
                <h2 className="font-display text-3xl sm:text-4xl">Your capital deserves clarity.</h2>
                <p className="photo-muted mt-4 text-sm leading-7">
                  Investment decisions should be supported by the information on the opportunity and a clear view of the account. The quality of the experience includes how plainly those opportunities are communicated.
                </p>
              </div>
            </div>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {[
                ['Explore with perspective', 'Read the available information before confirming an investment.'],
                ['Monitor with clarity', 'Keep the portfolio and the relevant financial activity in view.'],
                ['Participate with intention', 'Engage according to your own objectives and your understanding of the risks. Returns are not guaranteed.'],
              ].map(([title, copy]) => (
                <div key={title}>
                  <h3 className="font-display text-xl">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-nexus-blue">{copy}</p>
                </div>
              ))}
            </div>
            <Link to="/register" className="btn btn-primary mt-8">Explore opportunities</Link>
          </div>
        </section>

        <section className="border-t border-nexus-line bg-white">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1fr_1fr] md:py-20">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl">Confidence begins with transparency.</h2>
              <div className="mt-4 space-y-4 text-sm leading-7 text-nexus-blue">
                <p>Trust depends on responsible account operations, appropriate safeguards, and plain communication. The emphasis is on protecting access to the account, keeping financial records intact, and showing the status of activity.</p>
                <p>Security is part of the experience: credentials stay with you, and account activity can be reviewed. No certification or regulatory authorization is stated here beyond what the account itself shows.</p>
                <p className="font-medium text-nexus-ink">Your account. Your information. Your responsibility.</p>
                <p>Use a strong password, protect the sign-in details, and review activity regularly.</p>
              </div>
            </div>
            <div className="panel p-6 sm:p-8">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-nexus-gold-dark">Before you participate</p>
              <p className="mt-4 text-sm leading-7 text-nexus-blue">
                Investments involve risk, including the possible loss of capital. Values are not guaranteed and may change. Past activity on an account is not a forecast. Nothing on this website is individual financial, tax, or legal advice.
              </p>
              <p className="mt-4 text-sm leading-7 text-nexus-blue">
                Read the documentation, terms, and risks of an opportunity before confirming it. Availability depends on the account, the applicable terms, and eligibility.
              </p>
              <Link to="/risk-disclosure" className="mt-6 inline-block text-sm text-nexus-gold-dark underline underline-offset-4">Read the risk disclosure</Link>
            </div>
          </div>
        </section>

        <section id="membership" className="border-t border-nexus-line">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-20">
            <h2 className="font-display text-3xl sm:text-4xl">Your investment perspective starts here.</h2>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-nexus-blue">Getting started should be straightforward. Create an account, complete the verification the account requires, and review the services available to you.</p>
            <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-nexus-line bg-nexus-line md:grid-cols-2">
              <div className="bg-white p-6 sm:p-8">
                <p className="text-xs uppercase tracking-[0.14em] text-nexus-muted">Existing members</p>
                <h3 className="mt-3 font-display text-2xl">Welcome back to Nexus Edge.</h3>
                <p className="mt-3 text-sm leading-7 text-nexus-blue">Your portfolio, investment activity, and account information, brought together in one place.</p>
                <Link to="/login" className="btn btn-primary mt-6">Sign in</Link>
              </div>
              <div className="bg-nexus-dark p-6 sm:p-8">
                <p className="text-xs uppercase tracking-[0.14em] text-nexus-muted">New members</p>
                <h3 className="mt-3 font-display text-2xl">Discover a more connected investment experience.</h3>
                <p className="mt-3 text-sm leading-7 text-nexus-blue">Create an account to access the investment services available on the platform.</p>
                <Link to="/register" className="btn btn-secondary mt-6">Create account</Link>
              </div>
            </div>
          </div>
        </section>

        <section id="questions" className="border-t border-nexus-line bg-white">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-20">
            <h2 className="font-display text-3xl sm:text-4xl">Questions</h2>
            <div className="mt-8 divide-y divide-nexus-line border-y border-nexus-line">
              {questions.map(([question, answer]) => (
                <details key={question} className="group py-4">
                  <summary className="cursor-pointer list-none py-1 font-medium [&::-webkit-details-marker]:hidden">{question}</summary>
                  <p className="mt-2 max-w-3xl text-sm leading-7 text-nexus-blue">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-nexus-line">
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-end md:justify-between md:py-20">
            <div>
              <h2 className="max-w-xl font-display text-3xl sm:text-4xl">A broader perspective begins with a single decision.</h2>
              <p className="mt-3 text-sm leading-7 text-nexus-blue">Discover the Nexus Edge investment experience.</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link to="/register" className="btn btn-primary w-full sm:w-auto">Explore Nexus Edge</Link>
              <Link to="/login" className="btn btn-secondary w-full sm:w-auto">Access your account</Link>
            </div>
          </div>
        </section>

        <Contact />
      </main>
      <footer className="border-t border-nexus-line bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 px-4 py-10 sm:px-6 md:grid-cols-4 md:py-12">
          <div className="col-span-2 md:col-span-1">
            <p className="font-display text-lg">Nexus Edge</p>
            <p className="mt-2 text-sm font-medium">Capital. Connected to opportunity.</p>
            <p className="mt-3 text-sm leading-6 text-nexus-blue">Bringing investment opportunities, financial intelligence, and portfolio visibility together through one account.</p>
          </div>
          <div className="text-sm">
            <p className="text-xs uppercase tracking-[0.12em] text-nexus-muted">Explore</p>
            <ul className="mt-3 space-y-2">
              <li><a href="#about">About</a></li>
              <li><a href="#opportunities">Investment opportunities</a></li>
              <li><a href="#philosophy">Our philosophy</a></li>
              <li><a href="#platform">Platform</a></li>
              <li><a href="#why">Why Nexus Edge</a></li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="text-xs uppercase tracking-[0.12em] text-nexus-muted">Account</p>
            <ul className="mt-3 space-y-2">
              <li><Link to="/login">Sign in</Link></li>
              <li><Link to="/register">Create account</Link></li>
              <li><Link to="/dashboard/portfolio">My portfolio</Link></li>
              <li><Link to="/dashboard">Your investment account</Link></li>
            </ul>
            <p className="mt-6 text-xs uppercase tracking-[0.12em] text-nexus-muted">Support</p>
            <ul className="mt-3 space-y-2">
              <li><a href="#contact">Contact</a></li>
              <li><a href="#questions">Questions</a></li>
              <li><Link to="/dashboard/support">Account assistance</Link></li>
            </ul>
          </div>
          <form
            className="col-span-2 text-sm md:col-span-1"
            onSubmit={async (event) => {
              event.preventDefault();
              const email = new FormData(event.currentTarget).get('email');
              try {
                await axios.post('/api/public/newsletter', { email });
                toast.success('Address saved.');
                event.currentTarget.reset();
              } catch (error: any) {
                toast.error(error.response?.data?.error || 'That address was not saved.');
              }
            }}
          >
            <p className="text-xs uppercase tracking-[0.12em] text-nexus-muted">Legal</p>
            <ul className="mt-3 space-y-2">
              <li><Link to="/terms-of-service">Terms and conditions</Link></li>
              <li><Link to="/privacy-policy">Privacy policy</Link></li>
              <li><Link to="/risk-disclosure">Risk disclosure</Link></li>
              <li><Link to="/cookie-policy">Cookie policy</Link></li>
            </ul>
            <label className="mt-6 block" htmlFor="newsletter-email">Notes by email</label>
            <div className="mt-2 flex flex-col gap-2 min-[420px]:flex-row">
              <input id="newsletter-email" type="email" name="email" required className="field min-w-0 flex-1" placeholder="name@email.com" />
              <button type="submit" className="btn btn-secondary">Join</button>
            </div>
          </form>
        </div>
        <div className="border-t border-nexus-line px-4 py-5 text-center text-xs leading-5 text-nexus-muted">
          <p>© 2026 Nexus Edge. All rights reserved.</p>
          <p className="mx-auto mt-2 max-w-3xl">Nexus Edge policy is to keep client capital on the account, release it only after a request is reviewed, and show the recorded terms before a position is opened. An investment can still rise or fall, and an investor may receive less than the capital committed. Past results are not a promise of future results.</p>
        </div>
      </footer>
    </div>
  );
}
