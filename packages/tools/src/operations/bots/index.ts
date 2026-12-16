import type { AnyOperation } from "../../operation";
import { botsCreate } from "./create";
import { botsGet } from "./get";
import { botsInterrupt } from "./interrupt";
import { botsList } from "./list";
import { botsMemoriesAdd, botsMemoriesSearch } from "./memories";
import { botsReadReply } from "./read-reply";
import {
	botsRoutinesCreate,
	botsRoutinesList,
	botsRoutinesUpdate,
} from "./routines";
import { botsSendMessage } from "./send-message";
import { botsUpdate } from "./update";

export const BOTS_OPERATIONS: AnyOperation[] = [
	botsList,
	botsGet,
	botsCreate,
	botsUpdate,
	botsSendMessage,
	botsReadReply,
	botsInterrupt,
	botsRoutinesList,
	botsRoutinesCreate,
	botsRoutinesUpdate,
	botsMemoriesAdd,
	botsMemoriesSearch,
];
