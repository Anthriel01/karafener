import { content } from '../src/content';
import { checkLevel } from './levelChecks';

const levels = content.levels.all();
const problems = levels.flatMap((level) => checkLevel(level, content));
for (const problem of problems) console.error(problem);
console.log(`validate:levels — ${levels.length} level(s), ${problems.length} problem(s)`);
if (problems.length > 0) process.exitCode = 1;
