import Head from "next/head";
import styles from "../styles/Home.module.css";
import { importPlayerData } from "./api/players";
import { loadWeights } from "./api/weights";
import { GetStaticProps } from "next";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { filterReducer } from "../utils/reducers";
import { initialFilterState, MODES, SORT_BY } from "../utils/constants";
import List from "../components/List";
import cx from "classnames";
import { Player, ProjectionWeights } from "../utils/types";
import Modal from "../components/Modal";
import WeightSliders from "../components/WeightSliders";
import { reblendAllPlayers } from "../utils/projections";

export interface IPageProps {
  players: any;
}

const Home = ({ playerData: playerDataProp, systems, playersBySystem, savedWeights }) => {
  const initialWeights = useMemo(() => {
    const w: ProjectionWeights = {};
    for (const system of systems) {
      w[system] = savedWeights?.[system] || { hitters: 100, pitchers: system === "zips" ? 0 : 100 };
    }
    return w;
  }, [systems, savedWeights]);

  const [weights, setWeights] = useState<ProjectionWeights>(initialWeights);
  const [playerData, setPlayerData] = useState(() =>
    reblendAllPlayers(playerDataProp, playersBySystem, initialWeights)
  );
  const [mode, setMode] = useState(MODES.DRAFT);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState(SORT_BY.PRICE);
  const [filter, setFilter] = useState("");
  const [hideFilters, dispatch] = useReducer(filterReducer, initialFilterState); // todo: move search and filter in here
  const [activePlayer, setActivePlayer] = useState<Player>();

  const [nomedPlayer, setNomedPlayer] = useState("");
  const [nomedPrice, setNomedPrice] = useState(0);
  const [showWeights, setShowWeights] = useState(false);

  const handleWeightChange = useCallback(
    (system: string, type: "hitters" | "pitchers", value: number) => {
      const newWeights = {
        ...weights,
        [system]: { ...weights[system], [type]: value },
      };
      setWeights(newWeights);
      setPlayerData(reblendAllPlayers(playerDataProp, playersBySystem, newWeights));

      fetch("/api/weights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newWeights),
      });
    },
    [weights, playerDataProp, playersBySystem]
  );

  useEffect(() => {
    const eventSource = new EventSource("http://localhost:8889/events");

    eventSource.onmessage = (event) => {
      console.log(event.data);

      if (event.data === "0") {
        setNomedPlayer("");
        setNomedPrice(0);
      } else if (isNaN(parseInt(event.data, 10))) {
        setNomedPlayer(event.data);
      } else {
        setNomedPrice(event.data);
      }
    };

    return () => {
      eventSource.close();
    };
  }, []);

  const toggleMode = () => {
    return setMode(mode === MODES.DRAFT ? MODES.EDIT : MODES.DRAFT);
  };

  const clearFilters = () => {
    setSearch("");
    setFilter("");
    dispatch({ type: "reset" });
  };

  const updatePlayers = (player) => {
    // todo: hook
    const positions = player.position.split("/");
    positions.forEach((pos) => {
      if (playerData[pos]) {
        const positionalData: Player[] = playerData[pos];
        const idx = positionalData.findIndex(({ id }) => id === player.id);
        positionalData[idx] = player;

        setPlayerData({
          ...playerData,
          [pos]: positionalData,
        });
      }
    });
    setActivePlayer(null);
  };

  const updatePlayer = async (updatedPlayer) => {
    await fetch("/api/player/update", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(updatedPlayer),
    });

    updatePlayers(updatedPlayer);
  };

  const setTier = async (player, position) => {
    console.log(player, position);

    const updatedPlayer = { ...player };
    if (!updatedPlayer.tiers) {
      updatedPlayer.tiers = [];
    }

    const tNum = updatedPlayer.tiers.indexOf(position);
    if (tNum > -1) {
      updatedPlayer.tiers.splice(tNum, 1);
    } else {
      updatedPlayer.tiers.push(position);
    }

    await fetch("/api/player/update", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(updatedPlayer),
    });

    updatePlayers(updatedPlayer);
  }

  const editPlayer = async (player) => {
    const updatedPlayer = { ...player };

    if (mode === MODES.DRAFT) {
      updatedPlayer.drafted = !updatedPlayer.drafted;

      await fetch("/api/player/update", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updatedPlayer),
      });
      updatePlayers(updatedPlayer);
    } else {
      setActivePlayer(player);
    }
  };

  return (
    <div className={styles.container}>
      <Head>
        <title>Draft App</title>
      </Head>

      <div className="head">
        <input
          className="search"
          type="search"
          value={search}
          placeholder="Search..."
          onChange={(e) => setSearch(e.target.value)}
        />
        <ul className="filters">
          {Object.keys(playerData).map((key) => (
            <li
              key={key}
              className={`button ${key === filter ? "active" : ""}`}
              onClick={() => (key !== filter ? setFilter(key) : setFilter(""))}
            >
              {key}
            </li>
          ))}
        </ul>

        <div className="hideFilters">
          <label>
            <input
              type="checkbox"
              checked={hideFilters.drafted}
              onChange={() => dispatch({ type: "drafted" })}
            />
            Hide Drafted Players
          </label>

          <label>
            <input
              type="checkbox"
              checked={hideFilters.injured}
              onChange={() => dispatch({ type: "injured" })}
            />
            Hide Injured Players
          </label>

          <label>
            <input
              type="checkbox"
              checked={hideFilters.negative}
              onChange={() => dispatch({ type: "negative" })}
            />
            Hide Negative Value Players
          </label>

          <label>
            <input
              type="checkbox"
              checked={hideFilters.avoid}
              onChange={() => dispatch({ type: "avoid" })}
            />
            Hide "Avoid" Players
          </label>

          <label>
            <select
              onChange={(e) => {
                setSortBy(e.target.value);
              }}
            >
              <option value={SORT_BY.PRICE}>Sort By Price</option>
              <option value={SORT_BY.ADP}>Sort By ADP</option>
            </select>
          </label>
        </div>

        <div className={cx("modeToggle", mode)} onClick={toggleMode}>
          {mode === MODES.DRAFT ? "Draft" : "Edit"} Mode
        </div>

        <div className="clearFilters" onClick={clearFilters}>
          Clear Filters
        </div>
      </div>
      <div className="board">
        {Object.entries(playerData).map(([key, val]) => {
          if (filter !== "" && key !== filter) {
            return null;
          }

          return (
            <List
              key={key}
              position={key}
              players={val}
              search={new RegExp(search, "i")}
              hide={hideFilters}
              playerAction={editPlayer}
              setTier={setTier}
              sort={sortBy}
            />
          );
        })}
      </div>

      {nomedPlayer && (
        <div className="nomedPlayer">
          <h2>Current Nom: {nomedPlayer} - ${nomedPrice}</h2>
        </div>
      )}

      <div
        className={cx("modalOverlay", {
          show: activePlayer && mode === MODES.EDIT,
        })}
      >
        <Modal
          player={activePlayer}
          updateFn={updatePlayer}
          closeFn={() => setActivePlayer(null)}
        />
        <input
          type="hidden"
          name="id"
          value={activePlayer ? activePlayer.id : ""}
        />
        <input
          type="hidden"
          name="drafted"
          value={activePlayer ? activePlayer.drafted.toString() : ""}
        />
      </div>

      {systems.length > 0 && (
        <div className={cx("weightsDrawer", { open: showWeights })}>
          <div
            className="weightsTab"
            onClick={() => setShowWeights(!showWeights)}
          >
            Weights
          </div>
          <div className="weightsContent">
            <WeightSliders
              systems={systems}
              weights={weights}
              onChange={handleWeightChange}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default Home;

export const getStaticProps: GetStaticProps = async ({
  params,
}): Promise<{ props: any }> => {
  const { systems, playersBySystem, playerData } = await importPlayerData();
  const savedWeights = loadWeights();

  return {
    props: { playerData, systems, playersBySystem, savedWeights },
  };
};
