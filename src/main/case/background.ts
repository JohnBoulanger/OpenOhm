import type { Gadget } from "../../gadget/gadget";
import startWorker from "./worker?nodeWorker";

export const checkInBackground = (gadget: Gadget) =>
  new Promise<string[]>((resolve, reject) => {
    startWorker({ workerData: gadget }).once("message", resolve).once("error", reject);
  });
