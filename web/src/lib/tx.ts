"use client";

import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { usePublicClient, useWriteContract } from "wagmi";
import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError, type Hex, type TransactionReceipt } from "viem";

const REASONS: Record<string, string> = {
  NotChogOwner: "That Chog isn't in your wallet.",
  StatsMissing: "This Chog has no stats on the map yet.",
  StatsAlreadySet: "This Chog's stats are already on the map.",
  InvalidProof: "Those stats don't match the snapshot.",
  InvalidHex: "That isn't a valid district.",
  HexHeld: "Someone holds this district. Raid it instead.",
  NotHolder: "Your Chog doesn't hold this district.",
  HexAbandoned: "The paint here has faded. Claim it again.",
  Cooldown: "Your Chog is reloading. Try again in a bit.",
  RaidPending: "Your Chog already has a raid drying.",
  NoRaid: "There's no raid to resolve.",
  TooEarly: "The paint is still drying. Wait a couple of blocks.",
  OwnHex: "You can't raid your own turf.",
  NothingToFortify: "This district is already fortified to the cap.",
  BadSignature: "The check-in signature didn't verify.",
  CheckinExpired: "The check-in expired. Try again.",
  CheckinUsed: "You already checked in here today.",
  WrongPhase: "That isn't available right now in the season.",
  EnforcedPause: "The game is paused right now.",
  ERC20InsufficientAllowance: "Approve $CHOG first.",
  ERC20InsufficientBalance: "You don't have enough $CHOG.",
  WalletLimit: "That wallet already minted 3 practice Chogs.",
  SoldOut: "All practice Chogs are minted.",
};

export function explain(e: unknown): string {
  if (e instanceof BaseError) {
    if (e.walk((x) => x instanceof UserRejectedRequestError)) return "You cancelled in your wallet.";
    const revert = e.walk((x) => x instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      if (name && REASONS[name]) return REASONS[name];
      if (revert.reason) return revert.reason;
    }
    return e.shortMessage;
  }
  return e instanceof Error ? e.message : "Something went wrong.";
}

type Status = "idle" | "signing" | "pending" | "done" | "error";
type Request = Parameters<ReturnType<typeof useWriteContract>["writeContractAsync"]>[0];

export function useTx() {
  const { writeContractAsync } = useWriteContract();
  const client = usePublicClient();
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string>();
  const [hash, setHash] = useState<Hex>();

  const send = useCallback(
    async (req: Request): Promise<TransactionReceipt | undefined> => {
      setError(undefined);
      setStatus("signing");
      try {
        const h = await writeContractAsync(req);
        setHash(h);
        setStatus("pending");
        const receipt = await client!.waitForTransactionReceipt({ hash: h });
        if (receipt.status !== "success") throw new Error("The transaction reverted.");
        setStatus("done");
        await qc.invalidateQueries();
        return receipt;
      } catch (e) {
        setError(explain(e));
        setStatus("error");
        return undefined;
      }
    },
    [writeContractAsync, client, qc],
  );

  const reset = useCallback(() => {
    setStatus("idle");
    setError(undefined);
  }, []);

  return { send, reset, status, error, hash, busy: status === "signing" || status === "pending" };
}
