import { useEffect } from "react";
import { setIpfsGateway } from "@/lib/icons";
import { getIpfsGateway } from "@/lib/pinata.functions";

let bootstrapped = false;

/** Fetch the public IPFS gateway URL once per session and apply it. */
export function useIpfsGatewayBootstrap() {
  useEffect(() => {
    if (bootstrapped) return;
    bootstrapped = true;
    getIpfsGateway()
      .then(({ gateway }) => setIpfsGateway(gateway))
      .catch(() => {
        // keep the fallback (ipfs.io) — non-fatal
      });
  }, []);
}
