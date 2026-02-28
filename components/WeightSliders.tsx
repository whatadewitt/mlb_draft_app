import { useMemo } from "react";
import { ProjectionWeights } from "../utils/types";

const WeightSliders = ({
  systems,
  weights,
  onChange,
}: {
  systems: string[];
  weights: ProjectionWeights;
  onChange: (system: string, type: "hitters" | "pitchers", value: number) => void;
}) => {
  const totals = useMemo(() => {
    let hitterTotal = 0;
    let pitcherTotal = 0;
    for (const system of systems) {
      const sw = weights[system] || { hitters: 0, pitchers: 0 };
      hitterTotal += sw.hitters;
      pitcherTotal += sw.pitchers;
    }
    return { hitterTotal, pitcherTotal };
  }, [systems, weights]);

  const pct = (value: number, total: number) =>
    total > 0 ? Math.round((value / total) * 100) : 0;

  return (
    <div className="weightSliders">
      <div className="weightHeaders">
        <span className="weightHeaderLabel"></span>
        <span className="weightHeaderCol">Hit</span>
        <span className="weightHeaderCol">Pitch</span>
      </div>
      {systems.map((system) => {
        const sw = weights[system] || { hitters: 0, pitchers: 0 };
        const hPct = pct(sw.hitters, totals.hitterTotal);
        const pPct = pct(sw.pitchers, totals.pitcherTotal);
        return (
          <div key={system} className="weightRow">
            <span className="weightLabel">{system}</span>
            <div className="weightSlider">
              <input
                type="range"
                min={0}
                max={100}
                value={sw.hitters}
                onChange={(e) =>
                  onChange(system, "hitters", parseInt(e.target.value, 10))
                }
              />
              <span className="weightValue">{sw.hitters}</span>
              <span className="weightPct">{hPct}%</span>
            </div>
            <div className="weightSlider">
              <input
                type="range"
                min={0}
                max={100}
                value={sw.pitchers}
                onChange={(e) =>
                  onChange(system, "pitchers", parseInt(e.target.value, 10))
                }
              />
              <span className="weightValue">{sw.pitchers}</span>
              <span className="weightPct">{pPct}%</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default WeightSliders;
