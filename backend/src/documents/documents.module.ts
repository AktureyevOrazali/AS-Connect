import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service';
import { DocumentsController } from './documents.controller';
import { DocumentWorkflowService } from './document-workflow.service';
import { SignatureVerifierService } from './signature-verifier.service';
import { ApprovalDelegationsService } from './approval-delegations.service';
import { ApprovalDelegationsController } from './approval-delegations.controller';
import { DocumentVerificationController } from './document-verification.controller';
import { DocumentVerificationService } from './document-verification.service';

@Module({
  controllers: [
    DocumentsController,
    ApprovalDelegationsController,
    DocumentVerificationController,
  ],
  providers: [
    DocumentsService,
    DocumentWorkflowService,
    SignatureVerifierService,
    ApprovalDelegationsService,
    DocumentVerificationService,
  ],
  exports: [DocumentsService, SignatureVerifierService],
})
export class DocumentsModule {}
