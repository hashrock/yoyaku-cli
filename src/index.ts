#!/usr/bin/env node
import { Command } from "commander";
import { createContainer } from "./presentation/cli/container.js";
import { createProjectCommand } from "./presentation/cli/project.js";
import {
  createResourceCommand,
  createResourceGroupCommand,
} from "./presentation/cli/resource.js";
import { createRestrictionCommand } from "./presentation/cli/restriction.js";
import { createScheduleCommand } from "./presentation/cli/schedule.js";
import {
  createReserveCommand,
  createReservationListCommand,
  createAvailableCommand,
  createApproveCommand,
  createRejectCommand,
} from "./presentation/cli/reserve.js";

const container = createContainer();

const program = new Command();

program
  .name("yoyaku")
  .description("予約ページ作成CLIツール")
  .version("0.1.0");

program.addCommand(createProjectCommand(container));
program.addCommand(createResourceCommand(container));
program.addCommand(createResourceGroupCommand(container));
program.addCommand(createRestrictionCommand(container));
program.addCommand(createScheduleCommand(container));
program.addCommand(createReserveCommand(container));
program.addCommand(createReservationListCommand(container));
program.addCommand(createAvailableCommand(container));
program.addCommand(createApproveCommand(container));
program.addCommand(createRejectCommand(container));

program.parse();
