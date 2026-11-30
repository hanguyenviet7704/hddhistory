library;

//* Single project import
// Cũng tái xuất dart:async (Timer, unawaited), flutter_bloc, services
// (LengthLimitingTextInputFormatter) và tính năng knowledge_graph
// (KgEntityType, kgEntityTypeIcon…) — import trực tiếp ở đây sẽ bị báo thừa.
import 'package:hddhistory/hddhistory.dart';

//* Package imports
import 'package:dio/dio.dart';
import 'package:fpdart/fpdart.dart' hide State;
import 'package:freezed_annotation/freezed_annotation.dart';
import 'package:injectable/injectable.dart';
import 'package:retrofit/retrofit.dart';

//* Domain Layer - Entities
part 'domain/entities/coach_entity.dart';

//* Data Layer - Models, Datasource, Repository impl
part 'data/models/coach_model.dart';
part 'data/datasources/remote/coach_api.dart';
part 'data/repositories/coach_repository.dart';

//* Domain Layer - Repository interface, Use cases
part 'domain/repositories/i_coach_repository.dart';
part 'domain/usecases/get_coach_status_usecase.dart';
part 'domain/usecases/start_coach_conversation_usecase.dart';
part 'domain/usecases/get_coach_conversation_usecase.dart';
part 'domain/usecases/ask_coach_usecase.dart';

//* Presentation Layer - Helpers
part 'presentation/helpers/coach_tracking.dart';
part 'presentation/helpers/coach_answer_parser.dart';

//* Presentation Layer - Cubits + State
part 'presentation/cubits/coach_status_cubit.dart';
part 'presentation/cubits/coach_conversation_memory.dart';
part 'presentation/cubits/coach_state.dart';
part 'presentation/cubits/coach_cubit.dart';

//* Presentation Layer - Widgets
part 'presentation/widgets/coach_bubble.dart';
part 'presentation/widgets/coach_entry_button.dart';
part 'presentation/widgets/coach_sheet.dart';
part 'presentation/widgets/coach_message_list.dart';
part 'presentation/widgets/coach_answer_bubble.dart';
part 'presentation/widgets/coach_chips.dart';
part 'presentation/widgets/coach_composer.dart';

//* Parts for generated files
part 'coach.freezed.dart';
part 'coach.g.dart';
