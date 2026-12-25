#!/usr/bin/env node
import { Command, CommanderError } from 'commander'
import { registerAddCommand } from './commands/add.js'
import { registerInitCommand } from './commands/init.js'
import { registerListCommand } from './commands/list.js'
import { CliError, formatErrorJson, isCliError } from './lib/errors.js'
import { readCliVersion } from './lib/version.js'

const wantsJson = process.argv.includes('--json')
const program = new Command()

program
  .name('backkit')
  .description('Plughub CLI — add pluggable backend services to your app')
  .version(readCliVersion())
  .exitOverride()

program.configureOutput({
  writeErr: (text) => {
    if (!wantsJson) process.stderr.write(text)
  },
})

registerListCommand(program)
registerAddCommand(program)
registerInitCommand(program)

program.parseAsync(process.argv).catch((error: unknown) => {
  handleCliFailure(error, wantsJson)
})

function handleCliFailure(error: unknown, json: boolean): void {
  if (error instanceof CommanderError) {
    if (error.exitCode === 0) return
    if (json) {
      const message = error.message.replace(/^error:\s*/i, '').trim()
      process.stderr.write(`${formatErrorJson(new CliError('INVALID_ARGUMENT', message))}\n`)
    }
    process.exitCode = error.exitCode || 1
    return
  }

  const cliError = isCliError(error)
    ? error
    : new CliError('INTERNAL_ERROR', error instanceof Error ? error.message : String(error))

  if (json) {
    process.stderr.write(`${formatErrorJson(cliError)}\n`)
  } else {
    process.stderr.write(`\nerror: ${cliError.message}\n`)
    if (cliError.hint) process.stderr.write(`${cliError.hint}\n\n`)
  }
  process.exitCode = 1
}
