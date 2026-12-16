import {
  ArgumentsHost,
  Catch,
  HttpException,
  ParseUUIDPipe,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  Args,
  GqlArgumentsHost,
  GqlExceptionFilter,
  ID,
  Mutation,
  Query,
  Resolver,
} from '@nestjs/graphql';
import { GraphQLError } from 'graphql';
import { IsUUID } from 'class-validator';
import { ArgsType, Field } from '@nestjs/graphql';
import {
  AssistantshipResendArgs,
  AssistantshipAssignmentOption,
  AssistantshipFilters,
  AssistantshipOptions,
  AssistantshipPage,
  AssistantshipView,
  RegisterAssistantshipInput,
  AssistantshipStudentOption,
  AssistantshipStudentsArgs,
  AssistantshipCourseOption,
  AssistantshipTariffOption,
  AssistantshipBudgetSummary,
  SaveAssistantshipTariffInput,
} from './assistantships.dto';
import { AssistantshipsGuard } from './assistantships.guard';
import { AssistantshipsService } from './assistantships.service';

@ArgsType()
export class AssistantshipSemesterArgs {
  @Field(() => ID) @IsUUID() semesterId!: string;
}

@ArgsType()
export class AssistantshipIdArgs {
  @Field(() => ID) @IsUUID() id!: string;
}

@ArgsType()
export class AssistantshipCareerArgs {
  @Field(() => ID) @IsUUID() careerId!: string;
}

@Catch(HttpException)
class AssistantshipGqlExceptionFilter implements GqlExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost): GraphQLError {
    GqlArgumentsHost.create(host);
    const status = exception.getStatus();
    const response = exception.getResponse();
    const record =
      typeof response === 'object' && response !== null
        ? (response as Record<string, unknown>)
        : undefined;
    const code =
      typeof record?.code === 'string'
        ? record.code
        : status === 400
          ? 'BAD_USER_INPUT'
          : status === 403
            ? 'ACCESS_DENIED'
            : undefined;
    const rawMessage = record?.message ?? exception.message;
    const message = Array.isArray(rawMessage)
      ? rawMessage
          .filter((part): part is string => typeof part === 'string')
          .join(', ')
      : typeof rawMessage === 'string'
        ? rawMessage
        : exception.message;
    return new GraphQLError(message, {
      extensions: {
        ...(code ? { code } : {}),
        status,
      },
    });
  }
}

@Resolver()
@UseGuards(AssistantshipsGuard)
@UseFilters(AssistantshipGqlExceptionFilter)
export class AssistantshipsResolver {
  constructor(private readonly service: AssistantshipsService) {}

  @Query(() => AssistantshipPage)
  assistantships(
    @Args('filters', { nullable: true, type: () => AssistantshipFilters })
    filters?: AssistantshipFilters,
  ) {
    return this.service.list(filters ?? new AssistantshipFilters());
  }

  @Query(() => AssistantshipView, { nullable: true })
  assistantship(@Args() args: AssistantshipIdArgs) {
    return this.service.get(args.id);
  }

  @Query(() => AssistantshipOptions)
  assistantshipOptions() {
    return this.service.options();
  }

  @Query(() => [AssistantshipStudentOption])
  assistantshipStudents(@Args() args: AssistantshipStudentsArgs) {
    return this.service.students(args.search);
  }

  @Query(() => [AssistantshipCourseOption])
  assistantshipCareerCourses(@Args() args: AssistantshipCareerArgs) {
    return this.service.careerCourses(args.careerId);
  }

  @Query(() => [AssistantshipAssignmentOption])
  assistantshipAssignments(@Args() args: AssistantshipSemesterArgs) {
    return this.service.assignments(args.semesterId);
  }

  @Query(() => [AssistantshipTariffOption])
  assistantshipTariffs(@Args() args: AssistantshipSemesterArgs) {
    return this.service.tariffs(args.semesterId);
  }

  @Query(() => AssistantshipBudgetSummary)
  assistantshipBudgetSummary(@Args() args: AssistantshipSemesterArgs) {
    return this.service.budgetSummary(args.semesterId);
  }

  @Mutation(() => AssistantshipTariffOption)
  saveAssistantshipTariff(@Args('input') input: SaveAssistantshipTariffInput) {
    return this.service.saveTariff(input);
  }

  @Mutation(() => Boolean)
  deleteAssistantshipTariff(@Args() args: AssistantshipIdArgs) {
    return this.service.deleteTariff(args.id);
  }

  @Mutation(() => Boolean)
  resendAssistantshipSchedule(@Args() args: AssistantshipResendArgs) {
    return this.service.resendSchedule(args.id, args.recipient);
  }

  @Mutation(() => AssistantshipView)
  registerAssistantship(@Args('input') input: RegisterAssistantshipInput) {
    return this.service.register(input);
  }

  @Mutation(() => AssistantshipView)
  updateAssistantship(
    @Args('id', { type: () => ID }, new ParseUUIDPipe()) id: string,
    @Args('input') input: RegisterAssistantshipInput,
  ) {
    return this.service.update(id, input);
  }
}
