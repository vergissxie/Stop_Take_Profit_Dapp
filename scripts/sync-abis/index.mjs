import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd(), "..");
const contractsOut = path.join(root, "contracts", "out");
const targetDir = path.join(root, "types", "abi");

const targets = [
	"UniswapDemoStopTakeProfitCallback",
	"UniswapDemoStopTakeProfitReactive",
];

if (!fs.existsSync(contractsOut)) {
	console.log("[sync-abis] contracts/out not found. Keeping frozen ABI snapshots.");
	process.exit(0);
}

fs.mkdirSync(targetDir, { recursive: true });

const manifest = {
	version: 1,
	generatedAt: new Date().toISOString(),
	contracts: [],
};

for (const contractName of targets) {
	const artifactPath = path.join(contractsOut, `${contractName}.sol`, `${contractName}.json`);
	if (!fs.existsSync(artifactPath)) {
		console.log(`[sync-abis] skip ${contractName}, artifact not found.`);
		continue;
	}

	const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
	if (!artifact.abi) {
		console.log(`[sync-abis] skip ${contractName}, abi missing in artifact.`);
		continue;
	}

	const fileName = `${contractName}.abi.json`;
	const outputPath = path.join(targetDir, fileName);
	fs.writeFileSync(outputPath, JSON.stringify(artifact.abi, null, 2) + "\n", "utf8");

	manifest.contracts.push({
		name: contractName,
		file: fileName,
		source: "foundry-artifact",
	});

	console.log(`[sync-abis] wrote ${fileName}`);
}

const manifestPath = path.join(targetDir, "manifest.json");
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log("[sync-abis] manifest updated.");
