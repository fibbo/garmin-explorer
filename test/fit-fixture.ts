// Builds small .fit files for tests with the Garmin SDK.
import {
  Encoder,
  type FileIdMesg,
  Profile,
  type RecordMesg,
  type SessionMesg,
} from "@garmin/fitsdk";

export function fitFile(o: {
  /** UTC ms */
  start: number;
  /** [seconds from start, metres] */
  samples: [number, number | null][];
  gps?: boolean;
  /** [seconds from start, seconds] of each session; one for the whole file when missing */
  sessions?: [number, number][];
}): Uint8Array {
  const at = (s: number) => new Date(o.start + s * 1000);
  const encoder = new Encoder();
  const fileId: FileIdMesg = {
    type: "activity",
    manufacturer: "development",
    product: 0,
    timeCreated: at(0),
  };
  encoder.onMesg(Profile.MesgNum.FILE_ID, fileId);
  for (const [s, metres] of o.samples) {
    const record: RecordMesg = {
      timestamp: at(s),
      ...(metres == null ? {} : { distance: metres }),
      ...(o.gps === false
        ? {}
        : { positionLat: 566000000, positionLong: 101000000 }),
    };
    encoder.onMesg(Profile.MesgNum.RECORD, record);
  }
  const last = o.samples.at(-1)?.[0] ?? 0;
  for (const [s, seconds] of o.sessions ?? [[0, last]]) {
    const session: SessionMesg = {
      timestamp: at(s + seconds),
      startTime: at(s),
      totalElapsedTime: seconds,
    };
    encoder.onMesg(Profile.MesgNum.SESSION, session);
  }
  return encoder.close();
}
