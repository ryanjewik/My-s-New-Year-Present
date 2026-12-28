import type { AppSyncAuthorizerHandler } from "aws-lambda";
import { isMember, verifiedToken } from "./neon";

/** Lets only the two of us into the live channel, where cursors are shared. */
export const handler: AppSyncAuthorizerHandler = async ({ authorizationToken }) => {
  const token = await verifiedToken(`Bearer ${authorizationToken}`);
  try {
    return { isAuthorized: token !== null && (await isMember(token)) } as never;
  } catch (error) {
    console.error(error);
    return { isAuthorized: false } as never;
  }
};
