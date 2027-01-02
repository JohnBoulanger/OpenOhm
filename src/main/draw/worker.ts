import { parentPort, workerData } from "node:worker_threads";
import type { Gadget } from "../../gadget/gadget";
import { library, plugSizes } from "../../gadget/parts";
import { drawGadget } from "./draw";

parentPort!.postMessage(await drawGadget(workerData as Gadget, library, plugSizes));
