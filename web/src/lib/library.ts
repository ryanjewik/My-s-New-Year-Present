import type { DataSource } from "./data";
import { useRows } from "./useRows";

const mediaTable = (data: DataSource) => data.media;
const eventsTable = (data: DataSource) => data.events;
export const useMedia = () => useRows(mediaTable);
export const useEvents = () => useRows(eventsTable);
