library;

//* Single project import
// Cũng tái xuất dart:async (Timer, unawaited) và flutter_bloc — import trực
// tiếp ở đây sẽ bị báo thừa.
import 'package:hddhistory/hddhistory.dart';

//* Package imports
import 'package:dio/dio.dart';
import 'package:fpdart/fpdart.dart' hide State;
import 'package:freezed_annotation/freezed_annotation.dart';
import 'package:injectable/injectable.dart';
import 'package:retrofit/retrofit.dart';

//* Domain Layer - Entities
part 'domain/entities/kg_entity.dart';

//* Data Layer - Models, Datasource, Repository impl
part 'data/models/kg_models.dart';
part 'data/datasources/remote/knowledge_graph_api.dart';
part 'data/repositories/knowledge_graph_repository.dart';

//* Domain Layer - Repository interface
part 'domain/repositories/i_knowledge_graph_repository.dart';

//* Presentation Layer - Widgets
part 'presentation/widgets/kg_labels.dart';

//* Parts for generated files
part 'knowledge_graph.freezed.dart';
part 'knowledge_graph.g.dart';
