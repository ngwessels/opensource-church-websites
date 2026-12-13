"use client";

import { useDroppable } from "@dnd-kit/core";
import { Pencil, Trash2 } from "lucide-react";

import { FeatureTilesModule } from "@/components/modules/FeatureTilesModule";
import { HeroSlideshow } from "./HeroSlideshow";
import {
  FEATURES_REGION_ID,
  MAX_FEATURES_MODULES,
  getRegionModules,
  isFeaturesModuleType,
  isHeroSlideshowEnabled,
} from "@/lib/pages/regions";

function FeaturesModuleView({
  module,
  editing,
  heroCaptionVariant,
  previewViewport,
  onRemoveSlideshow,
  onEditSlideshow,
}) {
  return (
    <div className="group relative">
      {editing && (
        <div className="absolute right-3 top-3 z-30 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onEditSlideshow?.(module)}
            className="flex items-center gap-1 rounded-md bg-primary/90 px-2.5 py-1.5 text-xs font-medium text-primary-foreground backdrop-blur-sm hover:bg-primary"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => onRemoveSlideshow?.(module)}
            className="flex items-center gap-1 rounded-md bg-red-600/90 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm hover:bg-red-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </button>
        </div>
      )}
      {module.type === "feature_tiles" ? (
        <FeatureTilesModule module={module} editing={editing} />
      ) : (
        <HeroSlideshow
          module={module}
          editing={editing}
          captionLayout={heroCaptionVariant}
          previewViewport={previewViewport}
        />
      )}
    </div>
  );
}

export function DroppableFeatures({
  page,
  editing,
  trayOpen = false,
  isDragActive,
  dragType,
  heroCaptionVariant = "bottomGradient",
  previewViewport = null,
  onRemoveSlideshow,
  onEditSlideshow,
}) {
  const modules = getRegionModules(page, FEATURES_REGION_ID);
  const isFull = modules.length >= MAX_FEATURES_MODULES;
  const draggingFeatures = isDragActive && isFeaturesModuleType(dragType);
  const showDropTarget =
    editing &&
    !isFull &&
    isHeroSlideshowEnabled(page) &&
    (trayOpen || draggingFeatures);

  const { setNodeRef, isOver } = useDroppable({
    id: "region-features",
    data: { kind: "features", regionId: FEATURES_REGION_ID },
    disabled: !showDropTarget,
  });

  if (!editing && modules.length === 0) return null;
  if (modules.length === 0 && !isHeroSlideshowEnabled(page)) return null;
  if (modules.length === 0 && !showDropTarget) return null;

  if (modules.length === 0 && showDropTarget) {
    const highlightClass = isOver || draggingFeatures ? "is-over" : "is-drag-active";
    return (
      <div
        ref={setNodeRef}
        className={`edit-region-drop edit-region-features ${highlightClass} is-editing`}
      >
        <p className="mb-1 text-center text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Features
        </p>
        <div
          className={`flex items-center justify-center border-2 border-dashed text-sm transition-colors ${
            isOver || draggingFeatures
              ? "h-32 border-primary/60 bg-primary/10 text-foreground"
              : "h-24 border-border bg-muted/80 text-muted-foreground"
          }`}
        >
          {draggingFeatures ? "Drop module here" : "Drag Slideshow or Feature Tiles from Content Library"}
        </div>
      </div>
    );
  }

  return (
    <div className="edit-region-features space-y-0">
      {modules.map((module) => (
        <FeaturesModuleView
          key={module.id}
          module={module}
          editing={editing}
          heroCaptionVariant={heroCaptionVariant}
          previewViewport={previewViewport}
          onRemoveSlideshow={onRemoveSlideshow}
          onEditSlideshow={onEditSlideshow}
        />
      ))}
      {showDropTarget && (
        <div
          ref={setNodeRef}
          className={`edit-region-drop ${isOver || draggingFeatures ? "is-over" : "is-drag-active"} is-editing`}
        >
          <div
            className={`flex items-center justify-center border-2 border-dashed text-sm transition-colors ${
              isOver || draggingFeatures
                ? "h-24 border-primary/60 bg-primary/10 text-foreground"
                : "h-16 border-border bg-muted/80 text-muted-foreground"
            }`}
          >
            {draggingFeatures ? "Drop module here" : "Add Slideshow or Feature Tiles"}
          </div>
        </div>
      )}
    </div>
  );
}

export { hasFeaturesSlideshow } from "@/lib/pages/regions";
