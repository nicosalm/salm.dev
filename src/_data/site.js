import { execSync } from "node:child_process";

const [gitHash, gitDate, gitDay] = execSync('git log -1 --format="%h %cI %cs"').toString().trim().split(" ");

const email = "nico@salm.dev";
const topics = "computing, history, and life";

export default {
    title: "salm.dev",
    description: `The personal website of Nico Salm, a software engineer from Wisconsin.`,
    topics,
    url: "https://salm.dev",
    author: { name: "Nico Salm", email, emailReversed: [...email].reverse().join("") },
    git: {
        hash: gitHash,
        date: gitDate,
        day: gitDay,
        url: `https://github.com/nicosalm/salm.dev/commit/${gitHash}`,
    },
};
