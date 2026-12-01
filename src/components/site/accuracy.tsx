/** "How accurate are these chances?": the back-test of the playoff chances over every finished season. */
import type { League } from "@/lib/site/model";
import { BACKTEST_SIMS, siteBacktest } from "@/lib/site/backtest";
import { ODDS_FROM_WEEK } from "@/lib/site/odds";
import { Sec } from "./ui";

const whole = (x: number) => `${Math.round(x * 100)}%`;

export function OddsAccuracy({ L }: { L: League }) {
  const bt = siteBacktest(L);
  if (!bt) return null;
  const { report, playoffsPage: c } = bt;
  const yrs = report.seasons;
  const label = (lo: number, hi: number) => (hi < 0.001 ? "0% (out in every run)" : lo > 0.99 ? "100% (in every run)" : `${Math.round(lo * 100)}% to ${Math.round(hi * 100)}%`);
  const mid = c.bins.find((b) => b.lo === 0.7);
  return (
    <Sec
      id="accuracy"
      title="How accurate are these chances?"
      note={`Every finished season (${yrs[0]}–${yrs[yrs.length - 1]}) replayed week by week from week ${report.fromWeek}, using only what was known at the time, and checked against who really made the playoffs. ${c.n} forecasts in all.`}
    >
      <div className="tbl">
        <table style={{ "--tmin": "520px" } as React.CSSProperties}>
          <caption className="sr">Playoff chances given in past seasons and how often they came true</caption>
          <thead>
            <tr>
              <th scope="col">Chance given</th>
              <th scope="col" className="num">Forecasts</th>
              <th scope="col" className="num">Average given</th>
              <th scope="col">Made the playoffs</th>
            </tr>
          </thead>
          <tbody>
            {c.bins.map((b) => (
              <tr key={b.lo}>
                <td>{label(b.lo, b.hi)}</td>
                <td className="num">{b.n}</td>
                <td className="num">{whole(b.meanForecast)}</td>
                <td>
                  <div className="pctcell"><span className="num" style={{ textAlign: "right", fontSize: 14 }}>{whole(b.hitRate)}</span><div className="bar"><i style={{ width: `${b.hitRate * 100}%` }} /></div></div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="rules" style={{ marginTop: 16 }}>
        {mid && <li><span><b>The numbers mean what they say.</b> Teams given 70% to 90% made the playoffs {whole(mid.hitRate)} of the time (average given: {whole(mid.meanForecast)}). In a well-judged model, the two numbers in each row are close.</span></li>}
        <li><span><b>{c.sureButWrong === 0 ? "Never wrong when sure." : "When every run agreed."}</b> {c.sure} times every simulated run agreed (in every run, or out in every run), and {c.sureButWrong === 0 ? "none of them was wrong" : `${c.sureButWrong} turned out wrong`}.</span></li>
        <li><span><b>Much better than guessing.</b> The model removes {whole(report.playoffs.skill)} of the error of giving every team the league-wide average chance; for first-round byes, {whole(report.bye.skill)}.</span></li>
        <li><span><b>Titles are close to a lottery.</b> Title chances beat guessing by only {whole(report.title.skill)}. Fantasy playoff games are one week each and nearly a coin flip, so even the favourite usually doesn&rsquo;t win.</span></li>
      </ul>
      <p className="tnote">Chances are shown on the site from week {ODDS_FROM_WEEK}. Each past forecast was played out {BACKTEST_SIMS.toLocaleString("en-US")} times; the live page uses 20,000.</p>
    </Sec>
  );
}
