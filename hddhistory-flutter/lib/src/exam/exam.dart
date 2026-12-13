library;

//* Single project import
import 'package:hddhistory/hddhistory.dart';

//* Package imports
import 'package:dio/dio.dart';
import 'package:fpdart/fpdart.dart' hide State;
import 'package:freezed_annotation/freezed_annotation.dart';
import 'package:injectable/injectable.dart';
import 'package:retrofit/retrofit.dart';

//* Domain Layer - Entities
part 'domain/entities/exam_entities.dart';

//* Data Layer - Models, Datasources, Repositories
part 'data/models/exam_models.dart';
part 'data/datasources/remote/exam_api.dart';
part 'data/repositories/exam_repository.dart';

//* Domain Layer - Repository interface, Use cases
part 'domain/repositories/i_exam_repository.dart';
part 'domain/usecases/exam_usecases.dart';

//* Presentation Layer - Cubits + States
part 'presentation/cubits/exam_list_state.dart';
part 'presentation/cubits/exam_list_cubit.dart';
part 'presentation/cubits/exam_session_state.dart';
part 'presentation/cubits/exam_session_cubit.dart';

//* Presentation Layer - Widgets
part 'presentation/widgets/exam_common_widgets.dart';
part 'presentation/widgets/exam_question_widgets.dart';

//* Presentation Layer - Pages
part 'presentation/pages/exam_list_page.dart';
part 'presentation/pages/exam_take_page.dart';
part 'presentation/pages/exam_result_page.dart';

//* Parts for generated files
part 'exam.freezed.dart';
part 'exam.g.dart';
