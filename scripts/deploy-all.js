// deploy-sequence.js
const { spawn } = require('child_process');
const path = require('path');

// List of scripts to run in sequence
const scriptsToRun = [
    'deploy-mockerc20.js',
    'deploy-faucet.js',
];

// Function to run a script and return a promise
function runScript(scriptPath) {
    return new Promise((resolve, reject) => {
        console.log(`\n===== RUNNING: ${scriptPath} =====\n`);

        const scriptProcess = spawn('npx', ['hardhat', 'run', scriptPath]);

        scriptProcess.stdout.on('data', (data) => {
            process.stdout.write(data.toString());
        });

        scriptProcess.stderr.on('data', (data) => {
            process.stderr.write(data.toString());
        });

        scriptProcess.on('close', (code) => {
            if (code === 0) {
                console.log(`\n===== COMPLETED: ${scriptPath} =====\n`);
                resolve();
            } else {
                console.error(`\n===== FAILED: ${scriptPath} with code ${code} =====\n`);
                reject(new Error(`Script ${scriptPath} failed with code ${code}`));
            }
        });
    });
}

// Main function to run scripts sequentially
async function main() {
    try {
        console.log('Starting sequential deployment process...');

        for (const script of scriptsToRun) {
            const scriptPath = path.join('./scripts', script);
            await runScript(scriptPath);
        }

        console.log('All deployment scripts completed successfully!');
    } catch (error) {
        console.error('Deployment sequence failed:', error.message);
        process.exit(1);
    }
}

// Run the main function
main();