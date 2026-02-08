#!/usr/bin/env node
import { Command } from "commander";
import { createProjectCommand } from "./commands/project.js";
import {
  createResourceCommand,
  createResourceGroupCommand,
} from "./commands/resource.js";
import { createRestrictionCommand } from "./commands/restriction.js";
import { createScheduleCommand } from "./commands/schedule.js";
import {
  createReserveCommand,
  createReservationListCommand,
  createAvailableCommand,
  createApproveCommand,
  createRejectCommand,
} from "./commands/reserve.js";

const program = new Command();

program
  .name("yoyaku")
  .description("予約ページ作成CLIツール")
  .version("0.1.0");

program.addCommand(createProjectCommand());
program.addCommand(createResourceCommand());
program.addCommand(createResourceGroupCommand());
program.addCommand(createRestrictionCommand());
program.addCommand(createScheduleCommand());
program.addCommand(createReserveCommand());
program.addCommand(createReservationListCommand());
program.addCommand(createAvailableCommand());
program.addCommand(createApproveCommand());
program.addCommand(createRejectCommand());

program.parse();
