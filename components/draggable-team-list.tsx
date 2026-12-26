"use client";

import { Fragment } from "react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  sortableKeyboardCoordinates,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CrownIcon, GripIcon } from "@/components/icons";

export interface DraggableTeam {
  id: string;
  name: string;
  crestUrl: string | null;
}

export interface TableZones {
  championsLeagueSlots: number;
  europaLeagueSlots: number;
  conferenceLeagueSlots: number;
  playoffRelegationCount: number;
  directRelegationCount: number;
}

type ZoneMeta = {
  key: string;
  label: string;
  barClass: string;
  numClass: string;
  dotClass: string;
};

function getZone(position: number, total: number, zones?: TableZones): ZoneMeta | null {
  if (!zones) return null;
  const uclEnd = zones.championsLeagueSlots;
  const uelEnd = uclEnd + zones.europaLeagueSlots;
  const ueclEnd = uelEnd + zones.conferenceLeagueSlots;
  const directRelStart = total - zones.directRelegationCount + 1;
  const playoffStart = directRelStart - zones.playoffRelegationCount;

  if (position === 1 && uclEnd >= 1) {
    return {
      key: "champion",
      label: "Champion / UCL",
      barClass: "border-l-bk-champion",
      numClass: "text-bk-champion",
      dotClass: "bg-bk-champion",
    };
  }
  if (position <= uclEnd) {
    return {
      key: "ucl",
      label: "Champions League",
      barClass: "border-l-bk-ucl",
      numClass: "text-bk-ucl",
      dotClass: "bg-bk-ucl",
    };
  }
  if (position <= uelEnd) {
    return {
      key: "uel",
      label: "Europa League",
      barClass: "border-l-bk-uel",
      numClass: "text-bk-uel",
      dotClass: "bg-bk-uel",
    };
  }
  if (position <= ueclEnd) {
    return {
      key: "uecl",
      label: "Conference League",
      barClass: "border-l-bk-uecl",
      numClass: "text-bk-uecl",
      dotClass: "bg-bk-uecl",
    };
  }
  if (zones.playoffRelegationCount > 0 && position >= playoffStart && position < directRelStart) {
    return {
      key: "playoff",
      label: "Relegation Playoff",
      barClass: "border-l-bk-playoff",
      numClass: "text-bk-playoff",
      dotClass: "bg-bk-playoff",
    };
  }
  if (zones.directRelegationCount > 0 && position >= directRelStart) {
    return {
      key: "relegation",
      label: "Relegation",
      barClass: "border-l-bk-relegation",
      numClass: "text-bk-relegation",
      dotClass: "bg-bk-relegation",
    };
  }
  return null;
}

// Shared by the authenticated predict board, the admin finalize picker, and
// the guest predict form — one drag-and-drop team list implementation
// instead of three copies of the same dnd-kit wiring.
export function DraggableTeamList<T extends DraggableTeam>({
  teams,
  onReorder,
  disabled,
  zones,
}: {
  teams: T[];
  onReorder: (teams: T[]) => void;
  disabled?: boolean;
  zones?: TableZones;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = teams.findIndex((team) => team.id === active.id);
    const newIndex = teams.findIndex((team) => team.id === over.id);
    onReorder(arrayMove(teams, oldIndex, newIndex));
  }

  const uclEnd = zones?.championsLeagueSlots ?? 0;
  const uelEnd = uclEnd + (zones?.europaLeagueSlots ?? 0);
  const ueclEnd = uelEnd + (zones?.conferenceLeagueSlots ?? 0);
  const directRelStart = zones ? teams.length - zones.directRelegationCount + 1 : Infinity;
  const playoffStart = zones ? directRelStart - zones.playoffRelegationCount : Infinity;

  function dividerBefore(position: number): string | null {
    if (!zones) return null;
    if (zones.europaLeagueSlots > 0 && position === uclEnd + 1) return "Europa League";
    if (zones.conferenceLeagueSlots > 0 && position === uelEnd + 1) return "Conference League";
    if (position === ueclEnd + 1 && ueclEnd < playoffStart - 1) return "Mid-table";
    if (zones.playoffRelegationCount > 0 && position === playoffStart) return "Relegation Playoff";
    if (zones.directRelegationCount > 0 && position === directRelStart) return "Relegation Zone";
    return null;
  }

  return (
    <div>
      {zones && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-medium">
          <span className="text-bk-text-secondary flex items-center gap-1.5">
            <span className="bg-bk-champion h-2 w-2 rounded-full" />
            Champion
          </span>
          {zones.championsLeagueSlots > 0 && (
            <span className="text-bk-text-secondary flex items-center gap-1.5">
              <span className="bg-bk-ucl h-2 w-2 rounded-full" />
              UCL ({zones.championsLeagueSlots})
            </span>
          )}
          {zones.europaLeagueSlots > 0 && (
            <span className="text-bk-text-secondary flex items-center gap-1.5">
              <span className="bg-bk-uel h-2 w-2 rounded-full" />
              UEL ({zones.europaLeagueSlots})
            </span>
          )}
          {zones.conferenceLeagueSlots > 0 && (
            <span className="text-bk-text-secondary flex items-center gap-1.5">
              <span className="bg-bk-uecl h-2 w-2 rounded-full" />
              UECL ({zones.conferenceLeagueSlots})
            </span>
          )}
          {zones.playoffRelegationCount > 0 && (
            <span className="text-bk-text-secondary flex items-center gap-1.5">
              <span className="bg-bk-playoff h-2 w-2 rounded-full" />
              Playoff ({zones.playoffRelegationCount})
            </span>
          )}
          {zones.directRelegationCount > 0 && (
            <span className="text-bk-text-secondary flex items-center gap-1.5">
              <span className="bg-bk-relegation h-2 w-2 rounded-full" />
              Relegation ({zones.directRelegationCount})
            </span>
          )}
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext
          items={teams.map((team) => team.id)}
          strategy={verticalListSortingStrategy}
        >
          <ol className="bk-panel divide-bk-border divide-y overflow-hidden">
            {teams.map((team, index) => {
              const position = index + 1;
              const zone = getZone(position, teams.length, zones);
              const dividerLabel = dividerBefore(position);
              return (
                <Fragment key={team.id}>
                  {dividerLabel && (
                    <li
                      aria-hidden="true"
                      className="bg-bk-bg/80 text-bk-text-muted flex items-center gap-2 px-3 py-1 text-[10px] font-bold tracking-widest uppercase"
                    >
                      <span>{dividerLabel}</span>
                      <span className="bg-bk-border h-px flex-1" />
                    </li>
                  )}
                  <TeamRow
                    team={team}
                    position={position}
                    zone={zone}
                    disabled={Boolean(disabled)}
                  />
                </Fragment>
              );
            })}
          </ol>
        </SortableContext>
      </DndContext>
    </div>
  );
}

function TeamRow<T extends DraggableTeam>({
  team,
  position,
  zone,
  disabled,
}: {
  team: T;
  position: number;
  zone: ZoneMeta | null;
  disabled: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: team.id,
    disabled,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isFirst = position === 1 && zone?.key === "champion";

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`group flex items-center gap-3 border-l-[3px] px-3 py-2.5 transition-colors ${
        zone ? zone.barClass : "border-l-transparent"
      } ${
        isDragging
          ? "bg-bk-surface-elevated ring-bk-text/25 relative z-20 rounded-md shadow-2xl ring-1"
          : isFirst
            ? "bg-bk-champion/[0.06] hover:bg-bk-surface-raised"
            : "bg-bk-surface hover:bg-bk-surface-raised"
      }`}
    >
      <span
        className={`font-display flex w-7 shrink-0 items-center justify-center text-sm font-bold tabular-nums ${
          zone ? zone.numClass : "text-bk-text-secondary"
        }`}
      >
        {position}
      </span>

      {team.crestUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary admin-entered crest URLs, not in next/image's remote allowlist
        <img
          src={team.crestUrl}
          alt=""
          width={24}
          height={24}
          className="h-6 w-6 shrink-0 object-contain"
        />
      ) : (
        <span className="bg-bk-surface-elevated h-6 w-6 shrink-0 rounded-full" />
      )}

      <span className="flex min-w-0 flex-1 items-center gap-2 text-sm font-medium">
        <span className="truncate">{team.name}</span>
        {isFirst && <CrownIcon className="text-bk-champion h-3.5 w-3.5 shrink-0" />}
      </span>

      {!disabled && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="text-bk-text-muted hover:text-bk-text hover:bg-bk-surface-elevated flex h-8 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md transition-colors active:cursor-grabbing"
          aria-label={`Drag to reorder ${team.name}`}
        >
          <GripIcon className="h-4 w-4" />
        </button>
      )}
    </li>
  );
}
