/*
 * Telas do painel sem acesso a dados (recebem tudo por props). Cada uma mora no seu arquivo em ./views/;
 * este arquivo só repassa, para os imports antigos (`from "./views"`, `from "../views"`) continuarem valendo.
 * Telas novas: importe PageHeader de "@/components/panel/ui" e os tipos de "@/lib/panel-types".
 */
export type { Channel, VideoRow } from "@/lib/panel-types";
export { PageHeader } from "@/components/panel/ui";
export { PipelineView } from "./views/pipeline";
export { LibraryView } from "./views/library";
export { ProfilesView } from "./views/profiles";
