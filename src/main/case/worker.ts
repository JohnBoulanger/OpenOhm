import { parentPort, workerData } from "node:worker_threads";
import type { Gadget } from "../../gadget/gadget";
import { library, plugSizes } from "../../gadget/parts";
import { everyCheck } from "./everyCheck";

parentPort!.postMessage(await everyCheck(workerData as Gadget, library, plugSizes));
