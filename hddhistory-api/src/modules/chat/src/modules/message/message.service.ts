import { Injectable } from '@nestjs/common';

import { SocketGateway } from 'src/modules/socket/src/modules/gateway/socket.gateway';
import { StreamService } from 'src/modules/socket/src/modules/stream/stream.service';

@Injectable()
export class MessageService {
  constructor(
    private readonly socketGateway: SocketGateway,
    private readonly streamService: StreamService,
  ) {}

  async get() {
    setInterval(() => {
      this.socketGateway.server.to('123').emit('newMessage', {
        user: 'system',
      });
    }, 1000);
  }
}
