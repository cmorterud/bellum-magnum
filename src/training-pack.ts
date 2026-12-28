// Everything only the Training Grounds need: the page fetches it when it opens
// there (src/app/page-map.ts), so a visitor who goes straight to a battle never does.
// Import these from here, or as types only, in anything a battle loads.
export { basicTeamSize, sergeantId, sergeantName } from "./basic-rules";
export { basicReportHTML, recommendKit, reportWords, squadReportHTML } from "./basic-report";
export { BasicTrainingView } from "./basic-training-view";
export { SquadCourse } from "./coop/drill-view";
export { TrainingSession } from "./training";
export { onlineBoardHTML, trialResultHTML } from "./training-debrief";
export { LeaderboardClient, leaderboardPlayer, trainingCourseRevision } from "./training-leaderboard";
export { TrainingMarker } from "./training-markers";
export { bindTrainingMenu, trainingCue, trainingHUD, trainingMenu, trainingPrompt } from "./training-ui";
export type TrainingPack = typeof import("./training-pack");
