/* Só repassa as telas de ./views/ para os imports antigos (`from "./views"`) continuarem valendo. */
export type { Channel, VideoRow } from "@/lib/panel-types";
export { PageHeader } from "@/components/panel/ui";
export { PipelineView } from "./views/pipeline";
export { LibraryView } from "./views/library";
export { ProfilesView } from "./views/profiles";
