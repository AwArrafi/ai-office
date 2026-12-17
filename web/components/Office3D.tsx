"use client";

// Visual style adapted from bagusk99/kantor-ai-hermes (MIT): warm paper palette, rounded blocks,
// faint ink edges, chibi figures, glass partitions and signage painted on the floor.
import { Edges, OrbitControls, RoundedBox } from "@react-three/drei";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { CanvasTexture, type Group, type Mesh, RepeatWrapping, SRGBColorSpace } from "three";
import { lookOf } from "@/lib/look";
import { type DeskState, type Person, type Task, deskState } from "@/lib/mock";
import { inYear, type PlanRow } from "@/lib/plans";
import type { Room } from "@/lib/targets";
import { STATE_HEX } from "./Roadmap";

type V3 = [number, number, number];

// Layout in metres: x left→right, z back→front (camera looks from the front).
const W = 26; // floor x from -13 to 13
const D = 18; // floor z from -9 to 9
const ROOM_FRONT = -2; // kadiv and kadep rooms span z -9..-2, the department rooms z -2..9
const WALL_H = 1.5;
const DOOR = 2;

const C = {
  paper: "#ebe5d8",
  slab: "#d6cdbd",
  wall: "#f7f3eb",
  ink: "#2a2622",
  balsa: "#debd8e",
  dark: "#4a453e",
  screen: "#a9c6c9",
  card: "#f7f3eb",
  skin: "#e5ba91",
  trousers: "#38414c",
  shoes: "#2a2622",
  leaf: "#64825b",
  leaf2: "#839769",
  pot: "#c9ab86",
};
const STATE_COLOR: Record<DeskState, string> = { late: "#dc2626", soon: "#f59e0b", ok: "#22c55e" };

// The department rooms share the front of the floor side by side.
// shortcut: the floor fits 5 rooms; make W grow with the departments when there are more (the side panel lists them all).
const MAX_ROOMS = 5;
const MAX_KADEPS = 3;
const ROOM_TINTS = ["#cfe3d2", "#d3dff0", "#f0dcc6", "#e3d6ea", "#f1ead0"];

type Seat = { x: number; z: number; f: 1 | -1 };

// Desk clusters of 4 (two facing two) for n staff in a room of width w centred on x.
// f=1 faces the camera, f=-1 has its back to it; front-facing seats fill first so a small team shows faces.
// shortcut: two rows of clusters per room (8 seats in the narrowest room); add a row when a team outgrows it.
function clusters(x: number, w: number, n: number) {
  const cols = Math.min(Math.max(1, Math.floor((w - 0.6) / 3.8)), Math.max(1, Math.ceil(n / 4)));
  const gap = Math.min(w / cols, 5);
  const rows = n > cols * 4 ? [3.1, 6.2] : [3.5];
  const centers = rows.map((z) => Array.from({ length: cols }, (_, i) => ({ x: x + (i - (cols - 1) / 2) * gap, z })));
  const seats: Seat[] = centers.flatMap((row) =>
    ([1, -1] as const).flatMap((f) => row.flatMap((c) => [-0.8, 0.8].map((dx) => ({ x: c.x + dx, z: c.z - 0.4 * f, f })))),
  );
  return { centers: centers.flat(), seats };
}

type Props = {
  people: Person[];
  tasks: Task[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  away?: Record<string, string>; // person id → reason (Sakit, Cuti, ...) for approved leave today; their figure dozes at the desk
  rooms: { id: number; name: string; pct: number | null }[]; // one per department; pct null = no tugas inti, or not visible
  room: Room | null;
  onRoom: (room: Room) => void;
  year: number;
  plans: PlanRow[]; // drawn on the wall board
  onBoard: () => void;
};

export default function Office3D({ people, tasks, selectedId, onSelect, away = {}, rooms, room, onRoom, year, plans, onBoard }: Props) {
  const kadiv = people.find((p) => p.role === "kadiv");
  // Kadeps share the back right; one room each. A kadep may lead several departments, so they do not sit in one of them.
  const kadeps = people.filter((p) => p.role === "kadep").slice(0, MAX_KADEPS);
  const office = W / 2 / Math.max(1, kadeps.length);
  const shown = rooms.slice(0, MAX_ROOMS);
  const width = W / Math.max(1, shown.length);
  const seat = (p: Person, position: V3, rot = 0) => (
    <Workstation key={p.id} person={p} state={deskState(p.id, tasks)} away={away[p.id]} position={position} rotation={rot} selected={selectedId === p.id} onSelect={onSelect} />
  );

  return (
    <Canvas shadows="percentage" camera={{ position: [-14, 27, 32], fov: 38 }} dpr={[1, 1.5]}>
      <hemisphereLight args={["#ffffff", "#d9d2c3", 1.5]} />
      <directionalLight
        position={[-8, 20, 12]}
        color="#ffeed5"
        intensity={2.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.001}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={17}
        shadow-camera-bottom={-17}
      />

      <Building />
      <Surroundings />
      <RoadmapBoard year={year} plans={plans} onClick={onBoard} />
      <KadivRoom />
      <RoomFloor size={[W / 2, ROOM_FRONT + D / 2]} position={[-W / 4, (ROOM_FRONT - D / 2) / 2]} color="#e6dccb" selected={room === "divisi"} onClick={() => onRoom("divisi")} />
      {(kadeps.length ? kadeps : [null]).map((p, i) => {
        const x = office * (i + 0.5);
        return (
          <group key={p?.id ?? "kosong"}>
            <KadepRoom x={x} width={office} />
            {p && seat(p, [x, 0, -5.6])}
          </group>
        );
      })}

      {kadiv && seat(kadiv, [-6.5, 0, -5.6])}
      {shown.map((r, i) => {
        const x = -W / 2 + width * (i + 0.5);
        const staff = people.filter((p) => p.department_id === r.id && p.role === "staff");
        const { centers, seats } = clusters(x, width, staff.length);
        return (
          <group key={r.id}>
            <RoomFloor size={[width, D / 2 - ROOM_FRONT]} position={[x, (ROOM_FRONT + D / 2) / 2]} color={ROOM_TINTS[i]} selected={room === r.id} onClick={() => onRoom(r.id)} />
            {i > 0 && <Partition x={x - width / 2} />}
            {centers.map((c) => (
              <group key={`${c.x},${c.z}`}>
                <Rug position={[c.x, c.z]} size={[3.7, 2.9]} color="#d2c4a8" />
                <Block size={[3.3, 0.35, 0.05]} position={[c.x, 0.95, c.z]} color="#9dab90" round={0.02} />
              </group>
            ))}
            <Plant position={[x - width / 2 + 0.6, 0, -1.4]} />
            <FloorText text={`${r.name.toUpperCase()}${r.pct === null ? "" : ` · ${r.pct}%`}`} position={[x, Math.min(8.3, centers[centers.length - 1].z + 2.4)]} width={Math.min(width - 0.8, 5)} color="#4a453e" />
            {staff.slice(0, seats.length).map((p, j) => seat(p, [seats[j].x, 0, seats[j].z], seats[j].f === 1 ? 0 : Math.PI))}
          </group>
        );
      })}

      <OrbitControls target={[0, 0, 0.5]} maxPolarAngle={1.25} minDistance={8} maxDistance={40} enableDamping />
    </Canvas>
  );
}

// Clickable floor of a room, tinted; blue while selected. Furniture does not block the click, people do.
function RoomFloor({ size, position, color, selected, onClick }: { size: [number, number]; position: [number, number]; color: string; selected: boolean; onClick: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <mesh
      rotation-x={-Math.PI / 2}
      position={[position[0], 0.01, position[1]]}
      receiveShadow
      onClick={(e) => e.delta <= 4 && onClick()} // a longer move was a drag to turn the camera
      onPointerOver={() => {
        setHover(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = "";
      }}
    >
      <planeGeometry args={size} />
      <meshStandardMaterial color={selected ? "#8fb8f5" : color} transparent opacity={selected || hover ? 0.9 : 0.55} roughness={0.95} depthWrite={false} />
    </mesh>
  );
}

// Big board on the back wall: the year's RKA at a glance; a click opens the full roadmap.
function RoadmapBoard({ year, plans, onClick }: { year: number; plans: PlanRow[]; onClick: () => void }) {
  const [hover, setHover] = useState(false);
  const { texture, aspect } = useCanvasTexture(
    (ctx) => {
      const w = 1600, h = 520, x0 = 430, span = w - x0 - 40, top = 130;
      if (ctx.canvas.width !== w) return [w, h];
      const cut = (text: string, max: number) => {
        let t = text;
        while (ctx.measureText(t).width > max && t.length > 1) t = t.slice(0, -1);
        return t === text ? t : `${t.trimEnd()}…`;
      };
      ctx.fillStyle = "#fbfaf6";
      ctx.fillRect(0, 0, w, h);
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#1e3a5f";
      ctx.font = `700 46px ${FONT}`;
      ctx.fillText(`ROADMAP RKA ${year}`, 40, 50);
      ctx.font = `500 26px ${FONT}`;
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "right";
      ctx.fillText("klik untuk buka", w - 40, 50);
      ctx.textAlign = "left";
      ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"].forEach((m, i) => {
        const x = x0 + (span / 12) * i;
        ctx.fillStyle = "#64748b";
        ctx.fillText(m, x + 8, 102);
        ctx.fillStyle = "#e2e8f0";
        ctx.fillRect(x, top - 8, 2, h - top);
      });
      // shortcut: the board fits 7 plans; the dialog behind it lists them all.
      plans.slice(0, 7).forEach((r, i) => {
        const y = top + i * 54;
        ctx.fillStyle = "#1e293b";
        ctx.font = `600 27px ${FONT}`;
        ctx.fillText(cut(r.plan.title, x0 - 70), 40, y + 22);
        const rka = inYear(r.plan.plan_start, r.plan.plan_end, year);
        const real = inYear(r.start, r.due, year);
        if (rka) {
          ctx.fillStyle = "#cbd5e1";
          ctx.fillRect(x0 + rka.left * span, y + 2, rka.width * span, 9);
        }
        if (real) {
          ctx.fillStyle = `${STATE_HEX[r.state]}44`;
          ctx.fillRect(x0 + real.left * span, y + 15, real.width * span, 22);
          ctx.fillStyle = STATE_HEX[r.state];
          ctx.fillRect(x0 + real.left * span, y + 15, (real.width * span * r.progress) / 100, 22);
        }
      });
      if (!plans.length) {
        ctx.fillStyle = "#64748b";
        ctx.font = `500 34px ${FONT}`;
        ctx.fillText("Belum ada rencana RKA tahun ini", x0, h / 2);
      }
      return [w, h];
    },
    [year, JSON.stringify(plans)],
  );
  const bw = 10, bh = bw / aspect, y = WALL_H + 0.35 + bh / 2, z = -D / 2 - 0.06;
  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta <= 4) onClick();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = "";
      }}
    >
      {[-1, 1].map((s) => <Block key={s} size={[0.14, bh + 0.6, 0.1]} position={[s * bw * 0.35, WALL_H + (bh + 0.6) / 2, z - 0.06]} color={C.dark} />)}
      <Block size={[bw + 0.3, bh + 0.3, 0.12]} position={[0, y, z]} color={hover ? "#2563eb" : C.dark} />
      <mesh position={[0, y, z + 0.07]}>
        <planeGeometry args={[bw, bh]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </group>
  );
}

// Glass wall between two department rooms, open at the front as a passage.
function Partition({ x }: { x: number }) {
  const len = D / 2 - ROOM_FRONT - DOOR;
  const z = ROOM_FRONT + len / 2;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, WALL_H / 2, 0]}>
        <boxGeometry args={[0.04, WALL_H, len]} />
        <meshStandardMaterial color="#c4dadb" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      {[0.03, WALL_H].map((y) => <Block key={y} size={[0.08, 0.06, len]} position={[0, y, 0]} color={C.ink} />)}
      {[-len / 2, 0, len / 2].map((pz) => <Block key={pz} size={[0.08, WALL_H, 0.06]} position={[0, WALL_H / 2, pz]} color={C.ink} />)}
    </group>
  );
}

/* ---------- building shell ---------- */

function Building() {
  const roomDepth = ROOM_FRONT + D / 2;
  const roomZ = (-D / 2 + ROOM_FRONT) / 2;
  const planks = usePlanks();
  return (
    <group>
      {/* slab with a visible edge, like a cut-away model */}
      <Block size={[W + 0.6, 0.5, D + 0.6]} position={[0, -0.25, 0]} color={C.slab} edges />
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, (ROOM_FRONT + D / 2) / 2]} receiveShadow>
        <planeGeometry args={[W, D / 2 - ROOM_FRONT]} />
        <meshStandardMaterial map={planks} roughness={0.85} />
      </mesh>
      <FloorTile size={[W / 2, roomDepth]} position={[-W / 4, roomZ]} color="#e6dccb" />
      <FloorTile size={[W / 2, roomDepth]} position={[W / 4, roomZ]} color="#dfe3da" />

      {/* solid walls: back, sides, and the wall between the kadiv and kadep rooms */}
      <Block size={[W + 0.24, WALL_H, 0.12]} position={[0, WALL_H / 2, -D / 2 - 0.06]} color={C.wall} edges />
      <Block size={[0.12, WALL_H, D]} position={[-W / 2 - 0.06, WALL_H / 2, 0]} color={C.wall} edges />
      <Block size={[0.12, WALL_H, D]} position={[W / 2 + 0.06, WALL_H / 2, 0]} color={C.wall} edges />
      <Block size={[0.12, WALL_H, roomDepth]} position={[0, WALL_H / 2, roomZ]} color={C.wall} edges />

      {/* glass front with a door; the kadep rooms bring their own */}
      <GlassFront center={-W / 4} width={W / 2} />

      <FloorText text="RUANG KADIV" position={[-6.5, -2.7]} width={4.5} />
    </group>
  );
}

function GlassFront({ center, width }: { center: number; width: number }) {
  const half = width / 2;
  const len = half - DOOR / 2; // glass on each side of the door
  return (
    <group position={[center, 0, ROOM_FRONT]}>
      {[-1, 1].map((side) => {
        const cx = side * (DOOR / 2 + len / 2);
        return (
          <group key={side}>
            <mesh position={[cx, WALL_H / 2, 0]}>
              <boxGeometry args={[len, WALL_H, 0.04]} />
              <meshStandardMaterial color="#c4dadb" transparent opacity={0.3} depthWrite={false} />
            </mesh>
            <Block size={[len, 0.06, 0.08]} position={[cx, WALL_H, 0]} color={C.ink} />
            <Block size={[len, 0.06, 0.08]} position={[cx, 0.03, 0]} color={C.ink} />
            {[side * DOOR / 2, side * (DOOR / 2 + len / 2), side * (DOOR / 2 + len)].map((x) => (
              <Block key={x} size={[0.06, WALL_H, 0.08]} position={[x, WALL_H / 2, 0]} color={C.ink} />
            ))}
          </group>
        );
      })}
    </group>
  );
}

/* ---------- rooms ---------- */

function KadivRoom() {
  return (
    <group>
      <Rug position={[-6.5, -5.2]} size={[4.4, 3.4]} color="#c9b79c" />
      <Bookshelf position={[-9.5, 0, -8.6]} />
      <Bookshelf position={[-3.5, 0, -8.6]} />
      <Sofa position={[-12.1, 0, -5.5]} rotation={Math.PI / 2} />
      <Block size={[0.9, 0.35, 1.6]} position={[-10.8, 0.175, -5.5]} color={C.balsa} round={0.05} edges />
      <GuestChair position={[-7.1, 0, -4.1]} />
      <GuestChair position={[-5.9, 0, -4.1]} />
      <Plant position={[-12.3, 0, -8.3]} scale={1.2} />
      <Plant position={[-0.8, 0, -8.3]} />
    </group>
  );
}

function KadepRoom({ x, width }: { x: number; width: number }) {
  const side = width / 2;
  return (
    <group>
      <GlassFront center={x} width={width} />
      {x - side > 0 && <Block size={[0.12, WALL_H, ROOM_FRONT + D / 2]} position={[x - side, WALL_H / 2, (ROOM_FRONT - D / 2) / 2]} color={C.wall} edges />}
      <Rug position={[x, -5.2]} size={[Math.min(4.4, width - 1), 3.4]} color="#b9c4b5" />
      <Bookshelf position={[x + side / 2, 0, -8.6]} />
      {width > 8 && <Whiteboard position={[x - 2.5, 0, -8.85]} />}
      <GuestChair position={[x, 0, -4.1]} />
      <Plant position={[x + side - 0.7, 0, -8.3]} scale={1.2} />
      <Plant position={[x - side + 0.8, 0, -3]} scale={0.9} />
      <FloorText text="RUANG KADEP" position={[x, -2.7]} width={Math.min(4.5, width - 1)} />
    </group>
  );
}

/* ---------- outside ---------- */

// A loose mockup of the office surroundings at Jl. Sultan Agung, Jakarta: the street in front (+z),
// the Ciliwung canal and Jl. Latuharhary behind (-z), dense low blocks around. Not to scale.
const G = -0.5; // ground level; the office floor sits on a 0.5 m plinth
const CANAL: [number, number] = [-17, -11.5]; // z range
const FRONT_ROAD = 17.75;
const BACK_ROAD = -21.75;
const ROAD_W = 5.5;
const ASPHALT = "#5d6166";
const SIDEWALK = "#cdc5b3";
const LEAVES = ["#64825b", "#7d9a63", "#567a52"];
const CAR_COLORS = ["#c0563f", "#e8e4da", "#3d5a80", "#2f2b28", "#9aa3a8", "#d9a441"];

// [x, width, height, colour]
const FRONT_BLOCKS: [number, number, number, string][] = [
  [-30, 7, 4, "#e7d9c3"], [-22, 8, 3.2, "#d9c7b0"], [-13.5, 7, 4.5, "#efe3cf"], [-5, 8, 3.5, "#d4dccf"],
  [4, 8, 4, "#eadbc8"], [12.5, 7, 3, "#dcd3c6"], [21, 8, 5, "#e5d4bd"], [30, 8, 3.6, "#d8cfc0"],
];
const BACK_BLOCKS: [number, number, number, string][] = [
  [-30, 9, 10, "#e3dccf"], [-19, 10, 14, "#d6d0c4"], [-8, 9, 8, "#ece4d6"],
  [3, 11, 16, "#cfd8dc"], [14, 9, 9, "#e1d6c4"], [25, 10, 12, "#d9d4ca"],
];
const TREES: [number, number, number][] = [
  ...[-38, -30, -22, -14, -6, 1.5, 14, 22, 30, 38].map((x) => [x, 13.9, 1] as [number, number, number]),
  ...[-34, -18, -2, 16, 32].map((x) => [x, 21.6, 0.9] as [number, number, number]),
  ...[-12, -7, -2, 3, 8, 13].map((x) => [x, -10.4, 1.1] as [number, number, number]),
  ...[-30, -15, 0, 15, 30].map((x) => [x, -18.1, 1] as [number, number, number]),
  ...[-15.5, 15.5].flatMap((x) => [-7, -2, 3, 8].map((z) => [x, z, 1] as [number, number, number])),
  [-19, -5, 1.3], [-19, 5, 1.2], [19, -5, 1.2], [19, 5, 1.3],
];
const RAIL_POSTS = Array.from({ length: 31 }, (_, i) => -45 + i * 3);

function Surroundings() {
  return (
    <group>
      {/* ground in two pieces, leaving a gap for the canal */}
      <FloorTile size={[300, 150 - CANAL[1]]} position={[0, (150 + CANAL[1]) / 2]} color="#a7b78a" y={G} />
      <FloorTile size={[300, 150 + CANAL[0]]} position={[0, (CANAL[0] - 150) / 2]} color="#a7b78a" y={G} />

      {/* front yard: paving, parking, path to the entrance */}
      <FloorTile size={[34, 3.7]} position={[0, 11.15]} color="#d8d1c1" y={G + 0.01} />
      <FloorTile size={[3, 3.7]} position={[6, 11.15]} color="#c4baa6" y={G + 0.015} />
      {[-12, -10, -8, -6, -4, -2].map((x) => (
        <FloorTile key={x} size={[0.08, 2.4]} position={[x, 11.4]} color="#f4f0e6" y={G + 0.02} />
      ))}
      <Car color={CAR_COLORS[0]} position={[-11, G, 11.4]} rotation={Math.PI / 2} />
      <Car color={CAR_COLORS[1]} position={[-7, G, 11.4]} rotation={Math.PI / 2} />
      <Car color={CAR_COLORS[2]} position={[-5, G, 11.4]} rotation={Math.PI / 2} />
      <Block size={[3, 0.25, 0.6]} position={[6, G + 0.125, 9.6]} color={C.slab} />
      <Canopy />
      <Sign position={[11.5, G, 12.2]} />
      <Fence />

      <Road z={FRONT_ROAD} name="JL. SULTAN AGUNG" />
      <Road z={BACK_ROAD} name="JL. LATUHARHARY" />
      <MovingCar z={FRONT_ROAD - 1.4} dir={1} speed={7} start={-20} color={CAR_COLORS[3]} />
      <MovingCar z={FRONT_ROAD - 1.4} dir={1} speed={7} start={25} color={CAR_COLORS[5]} />
      <MovingCar z={FRONT_ROAD + 1.4} dir={-1} speed={6} start={5} color={CAR_COLORS[1]} />
      <MovingCar z={BACK_ROAD - 1.4} dir={1} speed={8} start={-5} color={CAR_COLORS[4]} />
      <MovingCar z={BACK_ROAD + 1.4} dir={-1} speed={6.5} start={30} color={CAR_COLORS[0]} />

      {/* Ciliwung canal: walls, water, railings on both banks */}
      <mesh rotation-x={-Math.PI / 2} position={[0, G - 0.6, (CANAL[0] + CANAL[1]) / 2]} receiveShadow>
        <planeGeometry args={[300, CANAL[1] - CANAL[0]]} />
        <meshStandardMaterial color="#5f97a8" roughness={0.25} metalness={0.1} />
      </mesh>
      {CANAL.map((z) => (
        <group key={z}>
          <Block size={[300, 0.9, 0.3]} position={[0, G - 0.45, z]} color="#bdb6a8" />
          <Block size={[90, 0.06, 0.06]} position={[0, G + 0.85, z + (z === CANAL[0] ? -0.25 : 0.25)]} color={C.dark} />
          {RAIL_POSTS.map((x) => (
            <Block key={x} size={[0.06, 0.85, 0.06]} position={[x, G + 0.42, z + (z === CANAL[0] ? -0.25 : 0.25)]} color={C.dark} />
          ))}
        </group>
      ))}
      <FloorText text="KALI CILIWUNG" position={[-14, (CANAL[0] + CANAL[1]) / 2]} width={7} y={G - 0.58} color="rgba(255,255,255,0.55)" />

      {/* neighbouring blocks: low shophouses across the street, taller ones across the canal */}
      {FRONT_BLOCKS.map(([x, w, h, c]) => <Shop key={x} position={[x, G, 27]} size={[w, h, 6]} color={c} rotation={Math.PI} />)}
      {BACK_BLOCKS.map(([x, w, h, c]) => <Shop key={x} position={[x, G, -31]} size={[w, h, 8]} color={c} />)}
      <Shop position={[-25, G, -3]} size={[9, 5, 7]} color="#e4d8c4" rotation={Math.PI / 2} />
      <Shop position={[-25, G, 7]} size={[7, 3.5, 7]} color="#d5ccbd" rotation={Math.PI / 2} />
      <Shop position={[25, G, -3]} size={[9, 6, 7]} color="#dcd5c8" rotation={-Math.PI / 2} />
      <Shop position={[25, G, 7]} size={[7, 4, 7]} color="#e8dcc8" rotation={-Math.PI / 2} />

      {TREES.map(([x, z, s], i) => <Tree key={`${x},${z}`} position={[x, G, z]} scale={s} leaf={LEAVES[i % 3]} />)}
      {[-34, -26, -18, -10, -2, 10, 18, 26, 34].map((x) => <Lamp key={x} position={[x, G, 14.4]} />)}
      {[-22, -7, 7, 22].map((x) => <Lamp key={x} position={[x, G, -18.6]} rotation={Math.PI} />)}
    </group>
  );
}

function Road({ z, name }: { z: number; name: string }) {
  const dashes = Array.from({ length: 31 }, (_, i) => -60 + i * 4);
  return (
    <group>
      {[-1, 1].map((s) => (
        <Block key={s} size={[300, 0.15, 1.4]} position={[0, G + 0.075, z + s * (ROAD_W / 2 + 0.7)]} color={SIDEWALK} />
      ))}
      <FloorTile size={[300, ROAD_W]} position={[0, z]} color={ASPHALT} y={G + 0.005} />
      {dashes.map((x) => <FloorTile key={x} size={[2, 0.12]} position={[x, z]} color="#f1ece0" y={G + 0.015} />)}
      <FloorText text={name} position={[-20, z + 1.4]} width={6} y={G + 0.02} color="rgba(255,255,255,0.7)" />
    </group>
  );
}

function Fence() {
  // two runs along the front of the yard, leaving the gate open at x 4..8
  const runs: [number, number][] = [[-17, 3.45], [8.55, 17]];
  return (
    <group>
      {runs.map(([a, b]) => (
        <group key={a}>
          {[0.35, 0.8].map((y) => <Block key={y} size={[b - a, 0.06, 0.06]} position={[(a + b) / 2, G + y, 13]} color={C.dark} />)}
          {Array.from({ length: Math.floor((b - a) / 1.5) + 1 }, (_, i) => (
            <Block key={i} size={[0.07, 0.9, 0.07]} position={[a + i * 1.5, G + 0.45, 13]} color={C.dark} />
          ))}
        </group>
      ))}
      {[3.7, 8.3].map((x) => <Block key={x} size={[0.5, 1.4, 0.5]} position={[x, G + 0.7, 13]} color="#e9e3d6" edges />)}
    </group>
  );
}

// Blue entrance canopy, after the blue band on the real building.
function Canopy() {
  return (
    <group position={[6, 0, 10.2]}>
      <Block size={[4.2, 0.18, 2]} position={[0, 2.5, 0]} color="#1d6fb8" edges />
      {[-1.9, 1.9].map((x) => <Block key={x} size={[0.12, 3, 0.12]} position={[x, 1, 0.85]} color={C.wall} />)}
    </group>
  );
}

function Sign({ position }: { position: V3 }) {
  const text = "paljaya";
  const { texture, aspect } = useCanvasTexture((ctx) => {
    const px = 120;
    ctx.font = `800 ${px}px ${FONT}`;
    const w = Math.ceil(ctx.measureText(text).width + px);
    const h = Math.ceil(px * 1.5);
    if (ctx.canvas.width !== w) return [w, h];
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.font = `800 ${px}px ${FONT}`;
    ctx.fillStyle = "#1d5fa8";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, h / 2);
    return [w, h];
  }, []);
  const width = 2.7;
  return (
    <group position={position}>
      <Block size={[3.3, 0.3, 0.6]} position={[0, 0.15, 0]} color="#bdb6a8" />
      <Block size={[3.1, 1.1, 0.3]} position={[0, 0.85, 0]} color="#ffffff" edges />
      <Block size={[3.1, 0.14, 0.32]} position={[0, 1.37, 0]} color="#1d6fb8" />
      <mesh position={[0, 0.8, 0.152]}>
        <planeGeometry args={[width, width / aspect]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </group>
  );
}

// Box building; window bands on its local +z face, which rotation turns toward the street.
function Shop({ position, size, color, rotation = 0 }: { position: V3; size: V3; color: string; rotation?: number }) {
  const [w, h, d] = size;
  const floors = Math.max(1, Math.round(h / 3));
  return (
    <group position={position} rotation-y={rotation}>
      <Block size={size} position={[0, h / 2, 0]} color={color} edges />
      <Block size={[w + 0.2, 0.2, d + 0.2]} position={[0, h + 0.1, 0]} color="#c9c0ae" />
      {Array.from({ length: floors }, (_, i) => (
        <Block key={i} size={[w * 0.82, 0.9, 0.05]} position={[0, i * 3 + 1.6, d / 2 + 0.03]} color="#7f9ea6" />
      ))}
    </group>
  );
}

function Tree({ position, scale, leaf }: { position: V3; scale: number; leaf: string }) {
  return (
    <group position={position} scale={scale}>
      <Cylinder radius={0.12} radiusBottom={0.17} height={1.5} position={[0, 0.75, 0]} color="#7a5a3e" />
      <mesh position={[0, 2.1, 0]} castShadow>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color={leaf} flatShading roughness={0.9} />
      </mesh>
      <mesh position={[0.35, 2.7, 0.15]} scale={0.65} castShadow>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color={C.leaf2} flatShading roughness={0.9} />
      </mesh>
    </group>
  );
}

function Lamp({ position, rotation = 0 }: { position: V3; rotation?: number }) {
  // arm reaches toward +z (the road) before rotation
  return (
    <group position={position} rotation-y={rotation}>
      <Cylinder radius={0.06} height={3.4} position={[0, 1.7, 0]} color={C.dark} />
      <Block size={[0.08, 0.08, 0.8]} position={[0, 3.35, 0.38]} color={C.dark} />
      <mesh position={[0, 3.25, 0.75]}>
        <boxGeometry args={[0.3, 0.1, 0.22]} />
        <meshStandardMaterial color="#fff6d8" emissive="#ffe9a8" emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}

// Nose points to +x.
function Car({ color, position, rotation = 0 }: { color: string; position: V3; rotation?: number }) {
  return (
    <group position={position} rotation-y={rotation}>
      <Block size={[2.1, 0.5, 1]} position={[0, 0.42, 0]} color={color} round={0.12} />
      <Block size={[1.1, 0.42, 0.9]} position={[-0.1, 0.85, 0]} color="#cfe0e3" round={0.1} />
      {[[-0.65, -0.5], [0.65, -0.5], [-0.65, 0.5], [0.65, 0.5]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.2, z]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.2, 0.2, 0.14, 12]} />
          <meshStandardMaterial color={C.ink} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function MovingCar({ z, dir, speed, start, color }: { z: number; dir: 1 | -1; speed: number; start: number; color: string }) {
  const ref = useRef<Group>(null);
  const span = 90; // loops from x -45 to 45
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const x = start + dir * speed * clock.elapsedTime + span / 2;
    ref.current.position.x = (((x % span) + span) % span) - span / 2;
  });
  return (
    <group ref={ref} position={[start, G, z]}>
      <Car color={color} position={[0, 0, 0]} rotation={dir > 0 ? 0 : Math.PI} />
    </group>
  );
}

/* ---------- a seat: desk, chair, figure, label ---------- */

function Workstation({ person, state, away, position, rotation, selected, onSelect }: {
  person: Person;
  state: DeskState;
  away?: string;
  position: V3;
  rotation: number;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const boss = person.role !== "staff";
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(person.id);
  };
  return (
    <group
      position={position}
      onClick={click}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      <group rotation-y={rotation}>
        {selected && <Ring color="#2563eb" z={-0.4} />}
        {state === "late" && !away && <PulseRing z={-0.4} />}
        <Desk wide={boss} off={!!away} />
        <OfficeChair z={-0.75} />
        <Figure person={person} z={-0.75} asleep={!!away} />
      </group>
      <Label
        text={away ? `${person.name} · ${away}` : person.name}
        dot={away ? "#94a3b8" : STATE_COLOR[state]}
        position={[0, 2.5, rotation ? 0.75 : -0.75]}
        selected={selected}
      />
    </group>
  );
}

function Desk({ wide, off = false }: { wide: boolean; off?: boolean }) {
  const w = wide ? 2 : 1.5;
  return (
    <group>
      <Block size={[w, 0.07, 0.8]} position={[0, 0.76, 0]} color={C.balsa} round={0.025} edges />
      {[-1, 1].map((sx) => (
        <Block key={sx} size={[0.06, 0.72, 0.7]} position={[sx * (w / 2 - 0.08), 0.36, 0]} color={C.dark} />
      ))}
      {/* monitor faces the seat at -z */}
      <Block size={[0.07, 0.17, 0.07]} position={[0, 0.88, 0.15]} color={C.dark} />
      <Block size={[0.3, 0.02, 0.2]} position={[0, 0.8, 0.15]} color={C.dark} />
      <Block size={[0.8, 0.48, 0.05]} position={[0, 1.18, 0.15]} color={C.dark} round={0.015} />
      <mesh position={[0, 1.18, 0.12]} rotation-y={Math.PI}>
        <planeGeometry args={[0.72, 0.4]} />
        <meshStandardMaterial color={off ? C.dark : C.screen} emissive={C.screen} emissiveIntensity={off ? 0 : 0.25} />
      </mesh>
      <Block size={[0.55, 0.025, 0.18]} position={[0, 0.81, -0.18]} color="#8a8479" round={0.008} />
      <Cylinder radius={0.06} height={0.13} position={[w / 2 - 0.25, 0.86, -0.15]} color={C.card} />
      {wide && <Block size={[0.4, 0.06, 0.3]} position={[-w / 2 + 0.35, 0.82, 0]} color="#e8ddc8" round={0.01} />}
    </group>
  );
}

function OfficeChair({ z }: { z: number }) {
  return (
    <group position={[0, 0, z]}>
      <Cylinder radius={0.05} height={0.4} position={[0, 0.25, 0]} color="#595d54" />
      {[0, 1, 2, 3, 4].map((i) => (
        <Block key={i} size={[0.05, 0.05, 0.32]} position={[Math.sin(i * 1.257) * 0.15, 0.05, Math.cos(i * 1.257) * 0.15]} rotation={[0, i * 1.257, 0]} color={C.dark} />
      ))}
      <Block size={[0.56, 0.12, 0.52]} position={[0, 0.48, 0]} color="#6f7468" round={0.05} />
      <Block size={[0.56, 0.6, 0.12]} position={[0, 0.85, -0.3]} color="#6f7468" round={0.05} />
    </group>
  );
}

// Seated chibi figure facing +z; origin on the floor under the seat.
// asleep: on leave today, slumped over the desk with eyes closed (still clickable).
function Figure({ person, z, asleep = false }: { person: Person; z: number; asleep?: boolean }) {
  const arms = useRef<Group>(null);
  const head = useRef<Group>(null);
  const body = useRef<Group>(null);
  const seed = [...person.id].reduce((a, ch) => a + ch.charCodeAt(0), 0); // stable per person
  const phase = seed * 1.7;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    if (asleep) {
      if (body.current) body.current.rotation.x = 0.75 + Math.sin(t * 1.6) * 0.02; // slow breathing
      return;
    }
    if (body.current) body.current.rotation.x = 0;
    if (arms.current) arms.current.position.y = Math.abs(Math.sin(t * 9)) * 0.015; // typing
    if (head.current) head.current.rotation.z = Math.sin(t * 0.8) * 0.06;
  });
  // Same template as the 2D avatar (lib/look.ts).
  const look = lookOf(person);
  const { shirt, skin, hairColor: hair } = look;
  const hijab = look.hair === "hijab";
  const lower = person.gender === "p" ? "#5d4a66" : C.trousers; // long skirt or trousers
  const fz = hijab ? 0.06 : 0; // face details sit in front of the headscarf
  return (
    <group position={[0, 0, z]}>
      {/* legs */}
      <Block size={[0.5, 0.16, 0.34]} position={[0, 0.6, 0]} color={lower} round={0.05} />
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <Block size={[0.2, 0.17, 0.42]} position={[sx * 0.13, 0.6, 0.22]} color={lower} round={0.05} />
          <Block size={[0.18, 0.42, 0.18]} position={[sx * 0.13, 0.33, 0.42]} color={lower} round={0.05} />
          <Block size={[0.19, 0.1, 0.3]} position={[sx * 0.13, 0.08, 0.48]} color={C.shoes} round={0.04} />
        </group>
      ))}
      {/* upper body pivots at the hips so it can lean onto the desk */}
      <group ref={body} position={[0, 0.7, 0]}>
      <group position={[0, -0.7, 0]}>
      {/* torso */}
      <Block size={[0.58, 0.58, 0.38]} position={[0, 0.96, 0]} color={shirt} round={0.1} />
      {!hijab && <Block size={[0.16, 0.14, 0.02]} position={[0, 1.18, 0.19]} rotation={[0, 0, Math.PI / 4]} color="#f1f5f9" />}
      {person.role !== "staff" && !hijab && <Block size={[0.07, 0.3, 0.02]} position={[0, 1.05, 0.195]} color="#8f2b2b" />}
      {/* arms reach for the keyboard */}
      <group ref={arms}>
        {[-1, 1].map((sx) => (
          <group key={sx}>
            <Block size={[0.15, 0.36, 0.16]} position={[sx * 0.37, 1.0, 0.02]} color={shirt} round={0.06} />
            <Block size={[0.14, 0.13, 0.4]} position={[sx * 0.3, 0.84, 0.2]} color={hijab ? shirt : skin} round={0.05} />
          </group>
        ))}
      </group>
      {/* head */}
      <group ref={head} position={[0, 1.3, 0]}>
        <Block size={[0.13, 0.12, 0.13]} position={[0, 0, 0]} color={skin} />
        <Oval scale={[0.33, 0.31, 0.29]} position={[0, 0.3, 0]} color={skin} />
        {hijab && (
          <>
            {/* headscarf wraps the head and drapes over the shoulders, leaving the face open */}
            <Oval scale={[0.38, 0.38, 0.34]} position={[0, 0.32, -0.03]} color={hair} />
            <Block size={[0.64, 0.34, 0.44]} position={[0, -0.02, 0]} color={hair} round={0.14} />
            <Oval scale={[0.22, 0.25, 0.1]} position={[0, 0.27, 0.25]} color={skin} />
          </>
        )}
        {[-1, 1].map((sx) => (
          <group key={sx}>
            <Oval scale={asleep ? [0.04, 0.008, 0.02] : [0.03, 0.045, 0.02]} position={[sx * 0.1, 0.3, 0.27 + fz]} color={C.ink} />
            {!hijab && <Oval scale={[0.05, 0.02, 0.01]} position={[sx * 0.17, 0.23, 0.255]} color="#d59a80" />}
            {look.glasses && (
              <>
                <Block size={[0.13, 0.022, 0.02]} position={[sx * 0.1, 0.36, 0.29 + fz]} color={C.ink} />
                <Block size={[0.13, 0.016, 0.02]} position={[sx * 0.1, 0.26, 0.29 + fz]} color={C.ink} />
                <Block size={[0.016, 0.1, 0.02]} position={[sx * 0.16, 0.31, 0.285 + fz]} color={C.ink} />
              </>
            )}
          </group>
        ))}
        {look.glasses && <Block size={[0.06, 0.02, 0.02]} position={[0, 0.355, 0.3]} color={C.ink} />}
        <Oval scale={[0.045, 0.012, 0.01]} position={[0, 0.2, 0.28 + fz]} color={person.gender === "p" ? "#c4505a" : "#895d4c"} />
        {look.beard && <Oval scale={[0.27, 0.14, 0.2]} position={[0, 0.17, 0.1]} color={hair} />}
        {/* hair: a cap pushed up and back so the face stays clear */}
        {(look.hair === "short" || look.hair === "long" || look.hair === "bob") && (
          <Oval scale={[0.35, 0.28, 0.3]} position={[0, 0.39, -0.04]} color={hair} />
        )}
        {look.hair === "curly" &&
          [[-0.18, 0.46, 0], [0, 0.52, 0], [0.18, 0.46, 0], [-0.1, 0.5, -0.15], [0.1, 0.5, -0.15], [0, 0.42, -0.24]].map((p, i) => (
            <Oval key={i} scale={[0.15, 0.13, 0.15]} position={p as V3} color={hair} />
          ))}
        {(look.hair === "long" || look.hair === "bob") && (
          <>
            <Block size={[0.6, look.hair === "long" ? 0.55 : 0.32, 0.2]} position={[0, look.hair === "long" ? 0.17 : 0.3, -0.17]} color={hair} round={0.09} />
            {[-1, 1].map((sx) => (
              <Block key={sx} size={[0.1, look.hair === "long" ? 0.42 : 0.24, 0.22]} position={[sx * 0.31, look.hair === "long" ? 0.2 : 0.3, -0.02]} color={hair} round={0.05} />
            ))}
          </>
        )}
      </group>
      </group>
      </group>
    </group>
  );
}

/* ---------- furniture ---------- */

function Bookshelf({ position }: { position: V3 }) {
  const books = ["#b4623a", "#2f4a6b", "#3f7a58", "#d5b49b", "#74598c", "#c9ab86"];
  return (
    <group position={position}>
      <Block size={[1.8, 1.3, 0.4]} position={[0, 0.65, 0]} color={C.balsa} round={0.03} edges />
      {[0.35, 0.8].map((y) =>
        books.map((c, i) => (
          <Block key={`${y}${i}`} size={[0.13, 0.32, 0.26]} position={[-0.6 + i * 0.24 + (y > 0.5 ? 0.06 : 0), y + 0.16, 0.08]} color={c} />
        )),
      )}
    </group>
  );
}

function Whiteboard({ position }: { position: V3 }) {
  return (
    <group position={position}>
      <Block size={[2.2, 0.9, 0.05]} position={[0, 1.05, 0.06]} color="#fbfaf6" edges />
      <Block size={[0.6, 0.04, 0.01]} position={[-0.5, 1.25, 0.09]} color="#2f4a6b" />
      <Block size={[0.9, 0.04, 0.01]} position={[-0.35, 1.1, 0.09]} color="#b4623a" />
      <Block size={[0.4, 0.3, 0.01]} position={[0.6, 1.1, 0.09]} color="#f2d48b" />
    </group>
  );
}

function Sofa({ position, rotation }: { position: V3; rotation: number }) {
  return (
    <group position={position} rotation-y={rotation}>
      <Block size={[2.2, 0.42, 0.85]} position={[0, 0.21, 0]} color="#b8c3a6" round={0.08} />
      <Block size={[2.2, 0.75, 0.25]} position={[0, 0.45, -0.32]} color="#9dab90" round={0.08} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Block size={[0.25, 0.6, 0.85]} position={[s * 1.1, 0.3, 0]} color="#9dab90" round={0.08} />
          <Block size={[0.45, 0.45, 0.15]} position={[s * 0.6, 0.6, -0.15]} rotation={[0, 0, s * 0.15]} color={s > 0 ? "#d5b49b" : "#e8ddc8"} round={0.06} />
        </group>
      ))}
    </group>
  );
}

function GuestChair({ position }: { position: V3 }) {
  // faces the desk behind it (-z)
  return (
    <group position={position}>
      <Block size={[0.5, 0.1, 0.5]} position={[0, 0.45, 0]} color="#d5b49b" round={0.04} />
      <Block size={[0.5, 0.45, 0.1]} position={[0, 0.72, 0.22]} color="#d5b49b" round={0.04} />
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => (
        <Block key={`${sx}${sz}`} size={[0.04, 0.42, 0.04]} position={[sx * 0.2, 0.21, sz * 0.2]} color={C.dark} />
      ))}
    </group>
  );
}

function Plant({ position, scale = 1 }: { position: V3; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <Cylinder radius={0.24} radiusBottom={0.18} height={0.45} position={[0, 0.225, 0]} color={C.pot} />
      {Array.from({ length: 7 }, (_, i) => {
        const a = i * 2.4;
        return (
          <Oval
            key={i}
            scale={[0.14, 0.32, 0.06]}
            position={[Math.cos(a) * 0.17, 0.6 + i * 0.07, Math.sin(a) * 0.17]}
            rotation={[0.35, a, Math.sin(a) * 0.6]}
            color={i % 2 ? C.leaf : C.leaf2}
          />
        );
      })}
    </group>
  );
}

function Rug({ position, size, color }: { position: [number, number]; size: [number, number]; color: string }) {
  return <FloorTile size={size} position={position} color={color} y={0.015} />;
}

function FloorTile({ size, position, color, y = 0.01 }: { size: [number, number]; position: [number, number]; color: string; y?: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[position[0], y, position[1]]} receiveShadow>
      <planeGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.95} />
    </mesh>
  );
}

function Ring({ color, z }: { color: string; z: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, z]}>
      <ringGeometry args={[1.05, 1.2, 48]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
}

function PulseRing({ z }: { z: number }) {
  const ref = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.scale.setScalar(1 + (clock.elapsedTime % 1.5) * 0.25);
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position={[0, 0.025, z]}>
      <ringGeometry args={[0.9, 1, 48]} />
      <meshBasicMaterial color={STATE_COLOR.late} transparent opacity={0.6} />
    </mesh>
  );
}

/* ---------- text ---------- */

// Text drawn onto canvas textures: no font download and no extra React roots (drei <Html> lost labels with React 19).
function useCanvasTexture(draw: (ctx: CanvasRenderingContext2D) => [number, number], deps: unknown[]) {
  const value = useMemo(() => {
    const canvas = document.createElement("canvas");
    const [w, h] = draw(canvas.getContext("2d")!); // first pass measures
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext("2d")!);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    return { texture: tex, aspect: w / h };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => () => value.texture.dispose(), [value]);
  return value;
}

const FONT = 'system-ui, "Segoe UI", sans-serif';

function Label({ text, dot, position, selected }: { text: string; dot: string; position: V3; selected: boolean }) {
  const { texture, aspect } = useCanvasTexture(
    (ctx) => {
      const px = 56;
      ctx.font = `600 ${px}px ${FONT}`;
      const w = Math.ceil(ctx.measureText(text).width + px * 2);
      const h = Math.ceil(px * 1.7);
      if (ctx.canvas.width !== w) return [w, h];
      ctx.font = `600 ${px}px ${FONT}`;
      ctx.fillStyle = selected ? "#1e293b" : "rgba(255,255,255,0.95)";
      ctx.strokeStyle = "rgba(42,38,34,0.15)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(2, 2, w - 4, h - 4, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = dot;
      ctx.beginPath();
      ctx.arc(px * 0.75, h / 2, px * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = selected ? "#ffffff" : "#2a2622";
      ctx.textBaseline = "middle";
      ctx.fillText(text, px * 1.25, h / 2 + px * 0.04);
      return [w, h];
    },
    [text, dot, selected],
  );
  const height = 0.5;
  return (
    <sprite position={position} scale={[height * aspect, height, 1]} renderOrder={10}>
      <spriteMaterial map={texture} depthTest={false} transparent />
    </sprite>
  );
}

function FloorText({ text, position, width, y = 0.03, color = "#8a8170" }: {
  text: string;
  position: [number, number];
  width: number;
  y?: number;
  color?: string;
}) {
  const { texture, aspect } = useCanvasTexture(
    (ctx) => {
      const px = 80;
      ctx.font = `700 ${px}px ${FONT}`;
      const w = Math.ceil(ctx.measureText(text).width + px);
      const h = Math.ceil(px * 1.4);
      if (ctx.canvas.width !== w) return [w, h];
      ctx.font = `700 ${px}px ${FONT}`;
      ctx.fillStyle = color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, w / 2, h / 2);
      return [w, h];
    },
    [text, color],
  );
  return (
    <mesh rotation-x={-Math.PI / 2} position={[position[0], y, position[1]]}>
      <planeGeometry args={[width, width / aspect]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}

// Pale wood planks for the department rooms.
function usePlanks() {
  const { texture } = useCanvasTexture((ctx) => {
    const s = 256;
    if (ctx.canvas.width !== s) return [s, s];
    ctx.fillStyle = "#e9d6b4";
    ctx.fillRect(0, 0, s, s);
    const row = s / 8;
    for (let r = 0; r < 8; r++) {
      ctx.fillStyle = r % 2 ? "#e4cfab" : "#ecdab9";
      ctx.fillRect(0, r * row, s, row - 2);
      ctx.fillStyle = "#d3bd96";
      ctx.fillRect(0, r * row + row - 2, s, 2);
      const off = ((r * 97) % s) | 0;
      ctx.fillRect(off, r * row, 2, row);
    }
    return [s, s];
  }, []);
  useEffect(() => {
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(W / 3, (D / 2 - ROOM_FRONT) / 3);
    texture.needsUpdate = true;
  }, [texture]);
  return texture;
}

/* ---------- primitives ---------- */

function Block({ size, position, rotation, color, round = 0, edges = false }: {
  size: V3;
  position: V3;
  rotation?: V3;
  color: string;
  round?: number;
  edges?: boolean;
}) {
  const mat = <meshStandardMaterial color={color} roughness={0.78} />;
  const line = edges && <Edges threshold={25} color={C.ink} transparent opacity={0.15} />;
  if (round) {
    return (
      <RoundedBox args={size} radius={round} smoothness={2} position={position} rotation={rotation} castShadow receiveShadow>
        {mat}
        {line}
      </RoundedBox>
    );
  }
  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow>
      <boxGeometry args={size} />
      {mat}
      {line}
    </mesh>
  );
}

function Cylinder({ radius, radiusBottom, height, position, color }: {
  radius: number;
  radiusBottom?: number;
  height: number;
  position: V3;
  color: string;
}) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <cylinderGeometry args={[radius, radiusBottom ?? radius, height, 16]} />
      <meshStandardMaterial color={color} roughness={0.78} />
    </mesh>
  );
}

function Oval({ scale, position, rotation, color }: { scale: V3; position: V3; rotation?: V3; color: string }) {
  return (
    <mesh scale={scale} position={position} rotation={rotation} castShadow>
      <sphereGeometry args={[1, 16, 12]} />
      <meshStandardMaterial color={color} roughness={0.78} />
    </mesh>
  );
}
