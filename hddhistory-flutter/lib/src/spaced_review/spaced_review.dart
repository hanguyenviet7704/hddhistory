library;

import 'dart:math' as math;

//* Single project import
import 'package:hddhistory/hddhistory.dart';

//* Package imports
import 'package:dio/dio.dart';
import 'package:fpdart/fpdart.dart' hide State;
import 'package:freezed_annotation/freezed_annotation.dart';
import 'package:injectable/injectable.dart';
import 'package:lottie/lottie.dart';
import 'package:retrofit/retrofit.dart';

//* Data Layer - Models, Datasources, Repositories
part 'data/models/spaced_review_today_model.dart';
part 'data/datasources/remote/spaced_review_api.dart';
part 'data/repositories/spaced_review_repository.dart';

//* Domain Layer - Entities, Repositories, Use Cases
part 'domain/entities/spaced_review_today_entity.dart';
part 'domain/repositories/i_spaced_review_repository.dart';
part 'domain/usecases/get_spaced_review_today_usecase.dart';
part 'domain/usecases/submit_spaced_review_usecase.dart';
part 'domain/usecases/record_practice_answers_usecase.dart';

//* Presentation Layer - BLoC or Cubit - States, Events, Cubits, Blocs
part 'presentation/cubits/spaced_review_state.dart';
part 'presentation/cubits/spaced_review_cubit.dart';

//* Presentation Layer - Pages
part 'presentation/pages/spaced_review_question_page.dart';
part 'presentation/pages/spaced_review_completion_page.dart';

//* Presentation Layer - Widgets
part 'presentation/widgets/spaced_review_home_card.dart';

//* Review player (question rendering shared by the review session)
part 'domain/entities/review_player_answer_result_entity.dart';
part 'presentation/helpers/review_player_choice_answer_state_mapper.dart';
part 'presentation/helpers/review_player_question_evaluator.dart';
part 'presentation/helpers/review_player_question_filter.dart';
part 'presentation/widgets/review_player_bottom_cta.dart';
part 'presentation/widgets/review_player_choice_answer_cards.dart';
part 'presentation/widgets/review_player_progress_dots.dart';
part 'presentation/widgets/review_player_question_arrange_body.dart';
part 'presentation/widgets/review_player_question_body_helpers.dart';
part 'presentation/widgets/review_player_question_choice_body.dart';
part 'presentation/widgets/review_player_question_cues_body.dart';
part 'presentation/widgets/review_player_question_drag_drop_body.dart';
part 'presentation/widgets/review_player_question_step.dart';
part 'presentation/widgets/review_player_question_stress_body.dart';
part 'presentation/widgets/review_player_result_bottom_sheet.dart';
part 'presentation/widgets/review_player_result_explanation_card.dart';
part 'presentation/widgets/review_player_result_explanation_content.dart';
part 'presentation/widgets/review_player_result_summary.dart';
part 'presentation/widgets/review_player_sentence_builder.dart';

//* Parts for generated files
part 'spaced_review.freezed.dart';
part 'spaced_review.g.dart';
